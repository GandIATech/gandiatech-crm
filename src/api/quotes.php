<?php
declare(strict_types=1);

function handle_quotes(string $method, ?int $id, ?string $action, array $user): void
{
    $pdo = Database::pdo();

    if ($id === null && $action !== null) {
        throw new HttpError('Recurso no encontrado.', 404);
    }

    if ($id === null && $method === 'GET') {
        $leadId = query_int('lead_id', 0, 0, PHP_INT_MAX);
        if ($leadId <= 0) {
            throw new HttpError('Indica el lead del presupuesto.', 422);
        }
        json_response(quotes_for_lead($leadId, $user));
    }

    if ($id === null && $method === 'POST') {
        $input = json_input();
        $leadId = int_or_null($input['lead_id'] ?? null);
        if ($leadId === null) {
            throw new HttpError('Revisa los campos marcados.', 422, ['lead_id' => 'El lead no es válido.']);
        }
        $lead = lead_full($leadId, $user);
        $projectType = quote_type_or_fail($input['project_type'] ?? 'consultoria');
        $calculation = quote_calculate(
            $input['items'] ?? [],
            $input['discount_percent'] ?? 0,
            $input['vat_rate'] ?? 21
        );

        $clientName = quote_client_field($input, 'client_name', 190)
            ?: (string) ($lead['contact_name'] ?? $lead['title'] ?? '');
        $clientCompany = quote_client_field($input, 'client_company', 190)
            ?: (string) ($lead['company'] ?? $lead['contact_company'] ?? '');
        $clientTaxId = quote_client_field($input, 'client_tax_id', 40);
        $clientAddress = quote_client_field($input, 'client_address', 255);
        $clientEmail = quote_client_field($input, 'client_email', 190)
            ?: (string) ($lead['contact_email'] ?? '');
        if ($clientEmail !== '' && !filter_var($clientEmail, FILTER_VALIDATE_EMAIL)) {
            throw new HttpError('Revisa los campos marcados.', 422, ['client_email' => 'Introduce un correo válido.']);
        }
        $notes = clean_string($input['notes'] ?? '', 3000);
        $company = quote_company_settings();

        $pdo->beginTransaction();
        try {
            $number = quote_next_number($pdo);
            $pdo->prepare(
                'INSERT INTO quotes (number, lead_id, project_type, client_name, client_company, client_tax_id,
                    client_address, client_email, company_name, company_tax_id, company_address, company_phone,
                    company_email, company_website, company_logo, subtotal, discount_percent, discount_amount,
                    vat_rate, vat_amount, total, notes, created_by, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([
                $number,
                $leadId,
                $projectType,
                $clientName,
                $clientCompany,
                $clientTaxId,
                $clientAddress,
                $clientEmail,
                $company['name'],
                $company['tax_id'],
                $company['address'],
                $company['phone'],
                $company['email'],
                $company['website'],
                $company['logo'],
                $calculation['subtotal'],
                $calculation['discount_percent'],
                $calculation['discount_amount'],
                $calculation['vat_rate'],
                $calculation['vat_amount'],
                $calculation['total'],
                $notes !== '' ? $notes : null,
                (int) $user['id'],
                now_utc(),
                now_utc(),
            ]);
            $quoteId = (int) $pdo->lastInsertId();

            $insertItem = $pdo->prepare(
                'INSERT INTO quote_items (quote_id, description, quantity, unit_price, line_total, position)
                 VALUES (?, ?, ?, ?, ?, ?)'
            );
            foreach ($calculation['items'] as $item) {
                $insertItem->execute([
                    $quoteId,
                    $item['description'],
                    $item['quantity'],
                    $item['unit_price'],
                    $item['line_total'],
                    $item['position'],
                ]);
            }

            // El valor del lead refleja el importe del último presupuesto generado.
            $pdo->prepare('UPDATE leads SET value = ?, updated_at = ? WHERE id = ?')
                ->execute([$calculation['total'], now_utc(), $leadId]);

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        log_activity(
            'lead',
            $leadId,
            'presupuesto_creado',
            'ha creado el presupuesto ' . $number . ' (' . quote_type_label($projectType) . ') por ' . quote_money($calculation['total'])
        );

        $recipients = array_values(array_diff(Notifier::ownerAndAdmins(int_or_null($lead['owner_id'])), [(int) $user['id']]));
        Notifier::send(
            $recipients,
            'quote',
            'Nuevo presupuesto ' . $number,
            $user['name'] . ' ha creado un presupuesto de ' . quote_type_label($projectType) . ' para «' . $lead['title']
                . '» por ' . quote_money($calculation['total']) . '.',
            crm_url('/app/leads/?lead=' . $leadId)
        );

        json_response(quote_full($quoteId, $user), 201);
    }

    if ($id !== null && $method === 'GET' && $action === null) {
        json_response(quote_full($id, $user));
    }

    if ($id !== null && $method === 'GET' && $action === 'pdf') {
        $quote = quote_full($id, $user);
        $pdf = QuotePdf::build($quote);
        $filename = 'presupuesto-' . str_replace('/', '-', (string) $quote['number']) . '.pdf';
        header('Content-Type: application/pdf');
        header('Content-Length: ' . (string) strlen($pdf));
        header('Content-Disposition: attachment; filename="' . Security::headerFilename($filename) . '"');
        header('Cache-Control: private, no-store');
        header('X-Content-Type-Options: nosniff');
        log_activity('lead', (int) $quote['lead_id'], 'presupuesto_descargado', 'ha descargado el presupuesto ' . $quote['number']);
        echo $pdf;
        exit;
    }

    throw new HttpError('Método no permitido.', 405);
}

function quote_client_field(array $input, string $key, int $max): string
{
    return clean_string($input[$key] ?? '', $max);
}

function quote_money(float $amount): string
{
    return number_format($amount, 2, ',', '.') . ' €';
}
