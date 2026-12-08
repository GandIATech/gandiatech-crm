<?php
declare(strict_types=1);

require_once BASE_PATH . '/src/api/_shared.php';

/**
 * Portal de cliente. El token del enlace es la única credencial y solo permite
 * leer la información pública del proyecto: estado, fases y comentarios
 * marcados como visibles para el cliente.
 */
function handle_public_project_share(string $rawToken): never
{
    $token = strtolower(trim($rawToken));
    if (strlen($token) < 32 || strlen($token) > 64 || !ctype_xdigit($token)) {
        throw new HttpError('Este enlace no es válido o ha dejado de estar disponible.', 404);
    }

    $pdo = Database::pdo();
    $stmt = $pdo->prepare(
        "SELECT p.*, c.name AS contact_name, c.company AS contact_company,
                u.name AS owner_name, u.avatar_color AS owner_color,
                (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.deleted_at IS NULL) AS tasks_total,
                (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'completada' AND t.deleted_at IS NULL) AS tasks_done
         FROM projects p
         LEFT JOIN contacts c ON c.id = p.contact_id
         LEFT JOIN users u ON u.id = p.owner_id
         WHERE p.share_token = ? AND p.deleted_at IS NULL"
    );
    $stmt->execute([$token]);
    $project = $stmt->fetch();
    if (!$project) {
        throw new HttpError('Este enlace no es válido o ha dejado de estar disponible.', 404);
    }

    $project = project_with_progress($project);

    $tasksStmt = $pdo->prepare(
        "SELECT id, title, status, due_date, completed_at, updated_at
         FROM tasks
         WHERE project_id = ? AND deleted_at IS NULL
         ORDER BY CASE WHEN status = 'completada' THEN 1 ELSE 0 END,
                  due_date IS NULL, due_date, id"
    );
    $tasksStmt->execute([(int) $project['id']]);

    $commentsStmt = $pdo->prepare(
        'SELECT author_name, body, created_at
         FROM project_comments
         WHERE project_id = ? AND client_visible = 1
         ORDER BY created_at DESC, id DESC'
    );
    $commentsStmt->execute([(int) $project['id']]);
    $tasks = $tasksStmt->fetchAll();
    $comments = $commentsStmt->fetchAll();

    $lastUpdated = (string) ($project['updated_at'] ?? '');
    foreach ($tasks as $task) {
        if ((string) ($task['updated_at'] ?? '') > $lastUpdated) {
            $lastUpdated = (string) $task['updated_at'];
        }
    }
    foreach ($comments as $comment) {
        if ((string) ($comment['created_at'] ?? '') > $lastUpdated) {
            $lastUpdated = (string) $comment['created_at'];
        }
    }

    json_response([
        'project' => [
            'name' => $project['name'],
            'status' => $project['status'],
            'progress' => (int) $project['progress'],
            'progress_mode' => $project['progress_mode'],
            'start_date' => $project['start_date'],
            'end_date' => $project['end_date'],
            'description' => $project['description'],
            'tasks_total' => (int) $project['tasks_total'],
            'tasks_done' => (int) $project['tasks_done'],
            'client_name' => $project['contact_name'],
            'client_company' => $project['contact_company'],
            'owner_name' => $project['owner_name'],
            'updated_at' => $lastUpdated,
        ],
        'tasks' => $tasks,
        'comments' => $comments,
        'brand' => [
            'app_name' => (string) Settings::get('app_name', 'GandiaTech CRM'),
            'company_name' => (string) Settings::get('quote_company_name', ''),
        ],
    ]);
}
