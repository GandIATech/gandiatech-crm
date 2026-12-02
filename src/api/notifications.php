<?php
declare(strict_types=1);

function handle_notifications(string $method, ?int $id, ?string $action): void
{
    $user = Auth::requireUser();
    $pdo = Database::pdo();

    if ($method === 'GET' && $id === null) {
        notify_due_tasks((int) $user['id']);

        $stmt = $pdo->prepare(
            'SELECT id, type, title, message, link, read_at, created_at
             FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 30'
        );
        $stmt->execute([$user['id']]);
        $items = $stmt->fetchAll();

        $unreadStmt = $pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL');
        $unreadStmt->execute([$user['id']]);

        json_response($items, 200, ['unread' => (int) $unreadStmt->fetchColumn()]);
    }

    if ($method === 'POST' && $id === null && $action === 'read-all') {
        $pdo->prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
            ->execute([now_utc(), $user['id']]);
        json_response(['message' => 'Notificaciones marcadas como leídas.']);
    }

    if ($method === 'POST' && $id !== null && $action === 'read') {
        $pdo->prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL')
            ->execute([now_utc(), $id, $user['id']]);
        $unreadStmt = $pdo->prepare('SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL');
        $unreadStmt->execute([$user['id']]);
        json_response(['unread' => (int) $unreadStmt->fetchColumn()]);
    }

    throw new HttpError('Acción no encontrada.', 404);
}

/**
 * Genera avisos in-app para las tareas del usuario que vencen hoy o que ya
 * están vencidas. Se ejecuta al abrir el panel de notificaciones y es
 * idempotente: como máximo un aviso por tarea y día.
 */
function notify_due_tasks(int $userId): void
{
    $pdo = Database::pdo();
    $stmt = $pdo->prepare(
        "SELECT id, title, due_date FROM tasks
         WHERE assigned_to = ? AND deleted_at IS NULL AND status <> 'completada'
           AND due_date IS NOT NULL AND due_date <= ? AND due_date >= ?
         ORDER BY due_date, id LIMIT 50"
    );
    // Se incluyen las vencidas de los últimos 30 días para no arrastrar
    // avisos de tareas antiguas que ya se están gestionando por otra vía.
    $stmt->execute([$userId, today(), date('Y-m-d', (int) strtotime('-30 days'))]);
    $tasks = $stmt->fetchAll();

    // Cada aviso apunta a su tarea. Se borran los que ya no corresponden a una
    // tarea pendiente (eliminada, completada o fuera del periodo), para que no
    // sigan apareciendo en el panel.
    $links = array_map(
        static fn (array $task): string => crm_url('/app/tasks/?task=' . (int) $task['id']),
        $tasks
    );
    if ($links === []) {
        $pdo->prepare("DELETE FROM notifications WHERE user_id = ? AND type = 'task_due'")
            ->execute([$userId]);
    } else {
        $placeholders = implode(', ', array_fill(0, count($links), '?'));
        $pdo->prepare(
            "DELETE FROM notifications
             WHERE user_id = ? AND type = 'task_due' AND link NOT IN ($placeholders)"
        )->execute(array_merge([$userId], $links));
    }

    if ($tasks === []) {
        return;
    }

    // Inicio del día local expresado en UTC, para no duplicar avisos.
    $start = gmdate('Y-m-d\\TH:i:s\\Z', (int) strtotime('today'));
    $exists = $pdo->prepare(
        "SELECT id FROM notifications
         WHERE user_id = ? AND type = 'task_due' AND link = ? AND created_at >= ? LIMIT 1"
    );
    $insert = $pdo->prepare(
        'INSERT INTO notifications (user_id, type, title, message, link, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );

    foreach ($tasks as $task) {
        $link = crm_url('/app/tasks/?task=' . (int) $task['id']);
        $exists->execute([$userId, $link, $start]);
        if ($exists->fetch()) {
            continue;
        }
        $overdue = (string) $task['due_date'] < today();
        $insert->execute([
            $userId,
            'task_due',
            ($overdue ? 'Tarea vencida: ' : 'Tarea para hoy: ') . $task['title'],
            $overdue
                ? 'La tarea «' . $task['title'] . '» venció el ' . $task['due_date'] . ' y sigue pendiente.'
                : 'Tienes una tarea pendiente para hoy: «' . $task['title'] . '».',
            $link,
            now_utc(),
        ]);
    }
}
