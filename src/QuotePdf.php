<?php
declare(strict_types=1);

/**
 * Maqueta el PDF de un presupuesto con un diseño sobrio: tipografía, líneas
 * y grises. La única nota de color es el logo de la empresa. Cada tipo de
 * proyecto cambia los textos, no la paleta.
 */
final class QuotePdf
{
    private const INK = [0.10, 0.10, 0.11];
    private const SOFT = [0.30, 0.30, 0.32];
    private const MUTED = [0.46, 0.46, 0.48];
    private const LINE = [0.72, 0.72, 0.74];
    private const FAINT = [0.88, 0.88, 0.89];
    private const WASH = [0.955, 0.955, 0.96];

    public static function build(array $quote): string
    {
        $typeKey = (string) ($quote['project_type'] ?? 'consultoria');
        $type = QUOTE_TYPES[$typeKey] ?? QUOTE_TYPES['consultoria'];

        $pdf = new CrmPdf();
        $left = $pdf->margin();
        $right = CrmPdf::width() - $left;
        $contentWidth = $right - $left;
        $company = [
            'name' => (string) ($quote['company_name'] ?? ''),
            'tax_id' => (string) ($quote['company_tax_id'] ?? ''),
            'address' => (string) ($quote['company_address'] ?? ''),
            'phone' => (string) ($quote['company_phone'] ?? ''),
            'email' => (string) ($quote['company_email'] ?? ''),
            'website' => (string) ($quote['company_website'] ?? ''),
            'logo' => (string) ($quote['company_logo'] ?? ''),
        ];

        // Cabecera: logo arriba a la izquierda y, debajo, el nombre y los
        // datos de la empresa. Los presupuestos anteriores a configurar el
        // logo usan el actual.
        $logoPath = $company['logo'] !== '' ? $company['logo'] : (string) Settings::get('quote_logo_path', '');
        $logo = quote_logo_absolute($logoPath);
        $logoInfo = $logo !== null ? $pdf->image($logo) : null;
        $logoWidth = 0.0;
        $logoHeight = 0.0;
        if (is_array($logoInfo)) {
            $maxWidth = 138.0;
            $maxHeight = 44.0;
            $scale = min($maxWidth / $logoInfo['width'], $maxHeight / $logoInfo['height']);
            $logoWidth = $logoInfo['width'] * $scale;
            $logoHeight = $logoInfo['height'] * $scale;
            $pdf->drawImage($left, CrmPdf::height() - 30 - $logoHeight, $logoWidth, $logoHeight);
        }

        // Nombre y datos de la empresa debajo del logo, alineados al margen.
        $infoX = $left;
        $infoTop = 30 + ($logoHeight > 0 ? $logoHeight : 0) + 10;
        $pdf->text($company['name'] !== '' ? $company['name'] : 'Empresa', $infoX, $pdf->top($infoTop), 13, true, self::INK);
        $detailTop = $infoTop + 15;
        $fiscal = array_values(array_filter([
            $company['tax_id'],
            $company['address'],
        ], static fn ($value) => trim($value) !== ''));
        $contact = array_values(array_filter([
            $company['phone'],
            $company['email'],
            $company['website'],
        ], static fn ($value) => trim($value) !== ''));
        foreach ([implode(' · ', $fiscal), implode(' · ', $contact)] as $line) {
            if ($line !== '') {
                $pdf->text($line, $infoX, $pdf->top($detailTop), 8, false, self::MUTED);
                $detailTop += 11.5;
            }
        }

        // Bloque derecho: título del documento, número y fecha.
        $pdf->text('PRESUPUESTO', $right, $pdf->top(48), 19, true, self::INK, 'right', 0);
        $pdf->text('Nº ' . (string) $quote['number'], $right, $pdf->top(66), 10, true, self::SOFT, 'right', 0);
        $pdf->text('Fecha ' . self::date((string) ($quote['created_at'] ?? '')), $right, $pdf->top(80), 8.5, false, self::MUTED, 'right', 0);
        $pdf->text(self::upper($type['label']), $right, $pdf->top(94), 8, true, self::SOFT, 'right', 0);

        // Regla superior de la cabecera.
        $lineTop = 118;
        $pdf->line($left, $pdf->top($lineTop), $right, $pdf->top($lineTop), 1.1, self::INK);
        $pdf->line($left, $pdf->top($lineTop + 3.5), $right, $pdf->top($lineTop + 3.5), 0.4, self::FAINT);

        // Cliente y datos del documento, en dos columnas sin fondos.
        $sectionTop = $lineTop + 26;
        $pdf->text('CLIENTE', $left, $pdf->top($sectionTop), 7.5, true, self::MUTED);
        $clientY = $sectionTop + 16;
        $clientLines = array_values(array_filter([
            (string) ($quote['client_name'] ?? ''),
            (string) ($quote['client_company'] ?? ''),
            (string) ($quote['client_tax_id'] ?? ''),
            (string) ($quote['client_address'] ?? ''),
            (string) ($quote['client_email'] ?? ''),
        ], static fn ($value) => trim($value) !== ''));
        foreach ($clientLines as $index => $clientLine) {
            $pdf->text($clientLine, $left, $pdf->top($clientY), $index === 0 ? 10.5 : 8.8, $index === 0, $index === 0 ? self::INK : self::MUTED);
            $clientY += 13;
        }

        $metaX = $left + $contentWidth * 0.62;
        $pdf->text('DATOS DEL DOCUMENTO', $metaX, $pdf->top($sectionTop), 7.5, true, self::MUTED);
        $metaRows = [
            ['Nº de presupuesto', (string) $quote['number']],
            ['Fecha de emisión', self::date((string) ($quote['created_at'] ?? ''))],
            ['Tipo de proyecto', $type['label']],
        ];
        $metaY = $sectionTop + 16;
        foreach ($metaRows as [$label, $value]) {
            $pdf->text($label, $metaX, $pdf->top($metaY), 8, false, self::MUTED);
            $pdf->text($value, $right, $pdf->top($metaY), 8.5, true, self::INK, 'right', 0);
            $metaY += 13;
        }

        $cursor = max($clientY, $metaY) + 10;

        // Objeto del documento: texto corrido, sin recuadros de color.
        $pdf->line($left, $pdf->top($cursor), $right, $pdf->top($cursor), 0.5, self::FAINT);
        $pdf->text('OBJETO', $left, $pdf->top($cursor + 18), 7.5, true, self::MUTED);
        $pdf->text($type['intro'], $left, $pdf->top($cursor + 33), 10.5, true, self::INK);
        $next = $pdf->paragraph(
            'Documento emitido con los datos facilitados por el cliente y la empresa emisora.',
            $left,
            $pdf->top($cursor + 46),
            $contentWidth,
            8.2,
            false,
            self::MUTED
        );
        $pdf->setY($next - 4);

        $blocks = [
            ['title' => $type['scope_title'], 'text' => $type['scope_text']],
            ['title' => $type['method_title'], 'text' => $type['method_text']],
        ];
        if (!empty($type['method_first'])) {
            $blocks = array_reverse($blocks);
        }
        foreach ($blocks as $block) {
            $pdf->ensureSpace(80, 60);
            $top = CrmPdf::height() - $pdf->y() + 18;
            $pdf->text($block['title'], $left, $pdf->top($top), 9.5, true, self::INK);
            $pdf->line($left, $pdf->top($top + 5), $right, $pdf->top($top + 5), 0.4, self::FAINT);
            $next = $pdf->paragraph($block['text'], $left, $pdf->top($top + 17), $contentWidth, 8.6, false, self::MUTED);
            $pdf->setY($next - 8);
        }

        // Tabla de servicios.
        $pdf->ensureSpace(140, 80);
        $tableTop = CrmPdf::height() - $pdf->y() + 18;
        self::itemsTable($pdf, $quote, $type, $tableTop, $left, $right);

        // Totales.
        $blockWidth = 210.0;
        $blockX = $right - $blockWidth;
        $pdf->ensureSpace(130, 80);
        $totalsTop = CrmPdf::height() - $pdf->y() + 10;
        $discountAmount = (float) $quote['discount_amount'];
        $discountText = $discountAmount > 0.004 ? '-' . self::money($discountAmount) : self::money(0.0);
        $totals = [
            ['Subtotal', self::money((float) $quote['subtotal'])],
            ['Descuento (' . self::percent((float) $quote['discount_percent']) . ')', $discountText],
            ['Base imponible', self::money((float) $quote['subtotal'] - $discountAmount)],
            ['IVA (' . self::percent((float) $quote['vat_rate']) . ')', self::money((float) $quote['vat_amount'])],
        ];
        $rowY = $totalsTop;
        foreach ($totals as $row) {
            $pdf->text($row[0], $blockX, $pdf->top($rowY + 4), 8.4, false, self::MUTED);
            $pdf->text($row[1], $right, $pdf->top($rowY + 4), 8.4, false, self::SOFT, 'right', 0);
            $pdf->line($blockX, $pdf->top($rowY + 10), $right, $pdf->top($rowY + 10), 0.4, self::FAINT);
            $rowY += 16;
        }
        $pdf->line($blockX, $pdf->top($rowY + 10), $right, $pdf->top($rowY + 10), 1.0, self::INK);
        $pdf->text('TOTAL', $blockX, $pdf->top($rowY + 28), 10.5, true, self::INK);
        $pdf->text(self::money((float) $quote['total']), $right, $pdf->top($rowY + 28), 13, true, self::INK, 'right', 0);
        $pdf->setY($pdf->top($rowY + 40));

        $notes = trim((string) ($quote['notes'] ?? ''));
        if ($notes !== '') {
            $pdf->ensureSpace(70, 70);
            $notesTop = CrmPdf::height() - $pdf->y() + 22;
            $pdf->text('OBSERVACIONES', $left, $pdf->top($notesTop), 7.5, true, self::MUTED);
            $next = $pdf->paragraph($notes, $left, $pdf->top($notesTop + 14), $contentWidth, 8.4, false, self::MUTED);
            $pdf->setY($next - 8);
        }

        self::footer($pdf, $quote, $type, $left, $right, $company);

        return $pdf->output();
    }

    private static function itemsTable(CrmPdf $pdf, array $quote, array $type, float $top, float $left, float $right): void
    {
        $columns = [
            ['label' => $type['item_label'], 'x' => $left, 'width' => 300.0, 'align' => 'left'],
            ['label' => $type['qty_label'], 'x' => $left + 302, 'width' => 48.0, 'align' => 'right'],
            ['label' => 'Precio unit.', 'x' => $left + 354, 'width' => 82.0, 'align' => 'right'],
            ['label' => 'Importe', 'x' => $left + 440, 'width' => $right - $left - 444, 'align' => 'right'],
        ];

        // Cabecera de tabla: gris muy claro, texto negro y regla inferior.
        $pdf->rect($left, $pdf->top($top + 22), $right - $left, 22, self::WASH);
        foreach ($columns as $column) {
            $pdf->text(
                self::upper($column['label']),
                $column['x'] + ($column['align'] === 'right' ? $column['width'] : 8),
                $pdf->top($top + 14),
                7.2,
                true,
                self::SOFT,
                $column['align'],
                0
            );
        }
        $pdf->line($left, $pdf->top($top + 22), $right, $pdf->top($top + 22), 0.8, self::INK);

        $rowTop = $top + 22;
        $index = 0;
        $items = $quote['items'] ?? [];
        foreach ($items as $item) {
            $description = (string) ($item['description'] ?? '');
            $lines = max(1, (int) ceil(CrmPdf::textWidth($description, 8.5) / 280));
            $rowHeight = max(20, $lines * 11 + 8);
            if (CrmPdf::height() - ($pdf->top($rowTop + $rowHeight)) < $pdf->margin() + 70) {
                $pdf->addPage();
                $rowTop = $pdf->margin();
                $pdf->rect($left, $pdf->top($rowTop + 22), $right - $left, 22, self::WASH);
                foreach ($columns as $column) {
                    $pdf->text(
                        self::upper($column['label']),
                        $column['x'] + ($column['align'] === 'right' ? $column['width'] : 8),
                        $pdf->top($rowTop + 14),
                        7.2,
                        true,
                        self::SOFT,
                        $column['align'],
                        0
                    );
                }
                $pdf->line($left, $pdf->top($rowTop + 22), $right, $pdf->top($rowTop + 22), 0.8, self::INK);
                $rowTop += 22;
            }
            $pdf->paragraph($description, $left + 8, $pdf->top($rowTop + 14), 280, 8.5, false, self::INK, 11);
            $pdf->text(self::qty((float) $item['quantity']), $columns[1]['x'] + $columns[1]['width'], $pdf->top($rowTop + 14), 8.5, false, self::SOFT, 'right', 0);
            $pdf->text(self::money((float) $item['unit_price']), $columns[2]['x'] + $columns[2]['width'], $pdf->top($rowTop + 14), 8.5, false, self::SOFT, 'right', 0);
            $pdf->text(self::money((float) $item['line_total']), $columns[3]['x'] + $columns[3]['width'], $pdf->top($rowTop + 14), 8.5, true, self::INK, 'right', 0);
            $pdf->line($left, $pdf->top($rowTop + $rowHeight), $right, $pdf->top($rowTop + $rowHeight), 0.4, self::FAINT);
            $rowTop += $rowHeight;
            $index++;
        }
        $pdf->setY($pdf->top($rowTop));
    }

    private static function footer(CrmPdf $pdf, array $quote, array $type, float $left, float $right, array $company): void
    {
        // El pie se pinta siempre en la última página, sin tapar la tabla.
        $top = CrmPdf::height() - $pdf->margin() - 40;
        $pdf->line($left, $pdf->top($top), $right, $pdf->top($top), 0.6, self::FAINT);
        $fiscal = array_values(array_filter([
            $company['name'],
            $company['tax_id'],
            $company['address'],
            $company['phone'],
            $company['email'],
            $company['website'],
        ], static fn ($value) => trim($value) !== ''));
        $pdf->text(implode(' · ', array_slice($fiscal, 0, 4)), $left, $pdf->top($top + 13), 7, false, self::MUTED);
        if (count($fiscal) > 4) {
            $pdf->text(implode(' · ', array_slice($fiscal, 4)), $left, $pdf->top($top + 23), 7, false, self::MUTED);
        }
        $pdf->text($type['footer'], $left, $pdf->top($top + 33), 7, false, self::MUTED);
        $pdf->text('Presupuesto ' . (string) $quote['number'] . ' · ' . $type['label'], $right, $pdf->top($top + 13), 7.5, true, self::SOFT, 'right', 0);
    }

    private static function upper(string $text): string
    {
        if (function_exists('mb_strtoupper')) {
            return mb_strtoupper($text, 'UTF-8');
        }
        return strtr(strtoupper($text), [
            'á' => 'Á', 'é' => 'É', 'í' => 'Í', 'ó' => 'Ó', 'ú' => 'Ú', 'ü' => 'Ü', 'ñ' => 'Ñ',
        ]);
    }

    private static function money(float $amount): string
    {
        return number_format($amount, 2, ',', '.') . ' €';
    }

    private static function percent(float $value): string
    {
        $formatted = rtrim(rtrim(number_format($value, 2, ',', '.'), '0'), ',');
        return $formatted . ' %';
    }

    private static function qty(float $value): string
    {
        return rtrim(rtrim(number_format($value, 3, ',', '.'), '0'), ',');
    }

    private static function date(string $value): string
    {
        $timestamp = strtotime($value);
        return $timestamp !== false ? date('d/m/Y', $timestamp) : date('d/m/Y');
    }
}
