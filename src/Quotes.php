<?php
declare(strict_types=1);

/** Tipos de proyecto con formatos de presupuesto diferenciados. */
const QUOTE_TYPES = [
    'consultoria' => [
        'label' => 'Consultoría',
        'short' => 'Consultoría',
        'intro' => 'Propuesta de servicios de consultoría',
        'accent' => [0.42, 0.29, 0.70],
        'item_label' => 'Servicio',
        'qty_label' => 'Cant.',
        'scope_title' => 'Alcance del servicio',
        'scope_text' => 'Analizamos la situación actual, identificamos oportunidades de mejora y acompañamos al equipo en la implantación de las recomendaciones acordadas.',
        'method_title' => 'Metodología y entregables',
        'method_text' => 'El trabajo se organiza en sesiones de análisis, entrevistas con el equipo y un informe final con hallazgos, recomendaciones y plan de acción.',
        'method_first' => false,
        'footer' => 'Propuesta válida durante 30 días. Los desplazamientos fuera de la zona habitual se presupuestan por separado.',
    ],
    'desarrollo_web' => [
        'label' => 'Desarrollo web',
        'short' => 'Desarrollo web',
        'intro' => 'Propuesta de diseño y desarrollo web',
        'accent' => [0.15, 0.38, 0.78],
        'item_label' => 'Fase / entregable',
        'qty_label' => 'Cant.',
        'scope_title' => 'Alcance del proyecto',
        'scope_text' => 'Diseño y desarrollo de la web acordada: arquitectura de contenidos, interfaz responsive, programación, integraciones y puesta en producción.',
        'method_title' => 'Fases y entregables',
        'method_text' => 'Cada fase se valida con el cliente antes de continuar. Se incluyen dos rondas de ajustes sobre el diseño y una sesión de formación para la gestión de contenidos.',
        'method_first' => false,
        'footer' => 'Propuesta válida durante 30 días. Hosting, dominio y licencias de terceros no están incluidos salvo que se indiquen en las líneas anteriores.',
    ],
    'mantenimiento' => [
        'label' => 'Mantenimiento',
        'short' => 'Mantenimiento',
        'intro' => 'Propuesta de mantenimiento y soporte',
        'accent' => [0.09, 0.55, 0.38],
        'item_label' => 'Servicio recurrente',
        'qty_label' => 'Meses',
        'scope_title' => 'Servicios incluidos',
        'scope_text' => 'Soporte técnico, actualizaciones de seguridad, copias de seguridad verificadas y resolución de incidencias sobre los sistemas acordados.',
        'method_title' => 'Nivel de servicio (SLA)',
        'method_text' => 'Incidencias críticas: respuesta en 4 horas laborables. Incidencias generales: respuesta en 1 día laborable. Se incluye un informe mensual de actividad.',
        'method_first' => true,
        'footer' => 'Propuesta válida durante 30 días. La renovación es anual y se revisa antes de cada vencimiento.',
    ],
];

function quote_type_or_fail(mixed $value): string
{
    $type = clean_string($value, 30);
    if (!array_key_exists($type, QUOTE_TYPES)) {
        throw new HttpError('Revisa los campos marcados.', 422, ['project_type' => 'Selecciona un tipo de proyecto válido.']);
    }
    return $type;
}

function quote_type_label(string $type): string
{
    return QUOTE_TYPES[$type]['label'] ?? ucfirst(str_replace('_', ' ', $type));
}

/** Datos de la empresa que firma la propuesta, con valores por defecto. */
function quote_company_settings(): array
{
    return [
        'name' => (string) Settings::get('quote_company_name', (string) Settings::get('app_name', 'GandiaTech CRM')),
        'tax_id' => (string) Settings::get('quote_company_tax_id', ''),
        'address' => (string) Settings::get('quote_company_address', ''),
        'phone' => (string) Settings::get('quote_company_phone', ''),
        'email' => (string) Settings::get('quote_company_email', (string) Settings::get('mail_from_email', '')),
        'website' => (string) Settings::get('quote_company_website', ''),
        'logo' => (string) Settings::get('quote_logo_path', ''),
    ];
}

function quote_logo_absolute(?string $relative): ?string
{
    $relative = trim((string) $relative);
    if ($relative === '') {
        return null;
    }
    $path = BASE_PATH . '/' . ltrim($relative, '/');
    $real = realpath($path);
    $base = realpath(BASE_PATH . '/data/uploads/quotes');
    if ($real === false || $base === false || !str_starts_with($real, $base)) {
        return null;
    }
    return is_file($real) ? $real : null;
}

/**
 * Valida las líneas del presupuesto y calcula importes. El descuento es un
 * porcentaje sobre el subtotal y el IVA se aplica sobre la base ya descontada.
 */
function quote_calculate(array $rawItems, mixed $discountPercent, mixed $vatRate): array
{
    if (!is_array($rawItems) || $rawItems === []) {
        throw new HttpError('Revisa los campos marcados.', 422, ['items' => 'Añade al menos un servicio al presupuesto.']);
    }
    if (count($rawItems) > 40) {
        throw new HttpError('El presupuesto admite un máximo de 40 líneas.', 422, ['items' => 'Demasiadas líneas.']);
    }

    $items = [];
    $subtotal = 0.0;
    $position = 10;
    foreach ($rawItems as $index => $raw) {
        if (!is_array($raw)) {
            continue;
        }
        $description = clean_string($raw['description'] ?? '', 190);
        if ($description === '') {
            throw new HttpError('Revisa los campos marcados.', 422, ['items' => 'Cada línea necesita una descripción.']);
        }
        $quantity = quote_number($raw['quantity'] ?? 1, 0.001, 100000);
        $unitPrice = quote_number($raw['unit_price'] ?? 0, 0, 999999999);
        $lineTotal = round($quantity * $unitPrice, 2);
        $subtotal += $lineTotal;
        $items[] = [
            'description' => $description,
            'quantity' => $quantity,
            'unit_price' => $unitPrice,
            'line_total' => $lineTotal,
            'position' => $position,
        ];
        $position += 10;
    }
    if ($items === []) {
        throw new HttpError('Revisa los campos marcados.', 422, ['items' => 'Añade al menos un servicio al presupuesto.']);
    }

    $discount = quote_number($discountPercent ?? 0, 0, 100);
    $vat = quote_number($vatRate ?? 21, 0, 100);
    $discountAmount = round($subtotal * $discount / 100, 2);
    $base = round($subtotal - $discountAmount, 2);
    $vatAmount = round($base * $vat / 100, 2);
    $total = round($base + $vatAmount, 2);

    return [
        'items' => $items,
        'subtotal' => round($subtotal, 2),
        'discount_percent' => $discount,
        'discount_amount' => $discountAmount,
        'vat_rate' => $vat,
        'vat_amount' => $vatAmount,
        'total' => $total,
    ];
}

function quote_number(mixed $value, float $min, float $max): float
{
    if (!is_numeric($value) || !is_finite((float) $value)) {
        throw new HttpError('Revisa los campos marcados.', 422, ['items' => 'Hay un importe o una cantidad no válida.']);
    }
    $number = (float) $value;
    if ($number < $min || $number > $max) {
        throw new HttpError('Revisa los campos marcados.', 422, ['items' => 'Hay un importe o una cantidad fuera de rango.']);
    }
    return round($number, 3);
}

/** Siguiente código del tipo 2026/001, dentro de la transacción de creación. */
function quote_next_number(PDO $pdo): string
{
    $year = date('Y');
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM quotes WHERE number LIKE ?');
    $stmt->execute([$year . '/%']);
    $next = (int) $stmt->fetchColumn() + 1;
    $exists = $pdo->prepare('SELECT id FROM quotes WHERE number = ?');
    for ($attempt = 0; $attempt < 1000; $attempt++) {
        $number = sprintf('%04d/%03d', (int) $year, $next + $attempt);
        $exists->execute([$number]);
        if (!$exists->fetch()) {
            return $number;
        }
    }
    throw new HttpError('No se pudo asignar un número al presupuesto.', 500);
}

/** Número orientativo que se asignará al siguiente presupuesto. */
function quote_preview_number(): string
{
    $year = date('Y');
    $stmt = Database::pdo()->prepare('SELECT COUNT(*) FROM quotes WHERE number LIKE ?');
    $stmt->execute([$year . '/%']);
    return sprintf('%04d/%03d', (int) $year, (int) $stmt->fetchColumn() + 1);
}

/** Comprueba el acceso al presupuesto a través del propietario del lead. */
function quote_full(int $id, ?array $user = null): array
{
    $sql = 'SELECT q.*, l.title AS lead_title, l.owner_id AS lead_owner_id,
                   u.name AS created_by_name
            FROM quotes q
            JOIN leads l ON l.id = q.lead_id
            LEFT JOIN users u ON u.id = q.created_by
            WHERE q.id = ? AND l.deleted_at IS NULL';
    $params = [$id];
    if ($user !== null && !user_can_view_all($user)) {
        $params[] = (int) $user['id'];
        $params[] = (int) $user['id'];
        $sql .= ' AND (l.owner_id = ? OR q.created_by = ?)';
    }
    $stmt = Database::pdo()->prepare($sql);
    $stmt->execute($params);
    $quote = $stmt->fetch();
    if (!$quote) {
        throw new HttpError('Presupuesto no encontrado.', 404);
    }
    $items = Database::pdo()->prepare(
        'SELECT id, description, quantity, unit_price, line_total, position
         FROM quote_items WHERE quote_id = ? ORDER BY position, id'
    );
    $items->execute([$id]);
    $quote['items'] = $items->fetchAll();
    $quote['project_type_label'] = quote_type_label((string) $quote['project_type']);
    return $quote;
}

function quotes_for_lead(int $leadId, array $user): array
{
    lead_full($leadId, $user);
    $stmt = Database::pdo()->prepare(
        'SELECT q.id, q.number, q.project_type, q.subtotal, q.discount_amount, q.vat_amount,
                q.total, q.created_at, u.name AS created_by_name
         FROM quotes q LEFT JOIN users u ON u.id = q.created_by
         WHERE q.lead_id = ? ORDER BY q.created_at DESC, q.id DESC'
    );
    $stmt->execute([$leadId]);
    $rows = $stmt->fetchAll();
    foreach ($rows as &$row) {
        $row['project_type_label'] = quote_type_label((string) $row['project_type']);
    }
    return $rows;
}
