<?php
declare(strict_types=1);

/**
 * Generador de PDF mínimo, sin dependencias externas. Escribe documentos A4
 * con fuentes Helvetica, líneas, rectángulos e imágenes JPEG/PNG. Se usa para
 * los presupuestos, donde no hace falta un motor completo de maquetación.
 */
final class CrmPdf
{
    private const PAGE_WIDTH = 595.28;   // A4 en puntos
    private const PAGE_HEIGHT = 841.89;

    private float $margin = 46.0;
    private string $content = '';
    private float $y;
    private array $pages = [];
    private ?array $image = null;

    public function __construct()
    {
        $this->y = self::PAGE_HEIGHT - $this->margin;
    }

    public static function width(): float
    {
        return self::PAGE_WIDTH;
    }

    public static function height(): float
    {
        return self::PAGE_HEIGHT;
    }

    public function margin(): float
    {
        return $this->margin;
    }

    /** Coordenada Y (desde abajo) a partir de una posición desde arriba. */
    public function top(float $fromTop): float
    {
        return self::PAGE_HEIGHT - $fromTop;
    }

    public function y(): float
    {
        return $this->y;
    }

    public function setY(float $y): void
    {
        $this->y = $y;
    }

    public function moveDown(float $points): void
    {
        $this->y -= $points;
    }

    public function ensureSpace(float $needed, float $footerReserve = 70.0): void
    {
        if ($this->y - $needed < $this->margin + $footerReserve) {
            $this->addPage();
        }
    }

    public function addPage(): void
    {
        $this->pages[] = $this->content;
        $this->content = '';
        $this->y = self::PAGE_HEIGHT - $this->margin;
    }

    public function text(
        string $text,
        float $x,
        float $y,
        float $size = 10,
        bool $bold = false,
        array $color = [0.12, 0.13, 0.16],
        string $align = 'left',
        float $width = 0
    ): void {
        $encoded = $this->encode($text);
        if ($encoded === '') {
            return;
        }
        $font = $bold ? 'F2' : 'F1';
        $drawX = $x;
        if ($align !== 'left') {
            $textWidth = self::textWidth($text, $size, $bold);
            if ($align === 'right') {
                $drawX = $width > 0 ? $x + $width - $textWidth : $x - $textWidth;
            } else {
                $drawX = $width > 0 ? $x + ($width - $textWidth) / 2 : $x - $textWidth / 2;
            }
        }
        $this->content .= sprintf(
            "BT /%s %.2F Tf %.3F %.3F %.3F rg 1 0 0 1 %.2F %.2F Tm (%s) Tj ET\n",
            $font,
            $size,
            $color[0],
            $color[1],
            $color[2],
            $drawX,
            $y,
            $encoded
        );
    }

    public function paragraph(
        string $text,
        float $x,
        float $y,
        float $width,
        float $size = 9,
        bool $bold = false,
        array $color = [0.36, 0.39, 0.45],
        float $lineHeight = 0
    ): float {
        $lineHeight = $lineHeight > 0 ? $lineHeight : $size * 1.45;
        $words = preg_split('/\s+/u', trim($text)) ?: [];
        $line = '';
        $cursorY = $y;
        foreach ($words as $word) {
            $candidate = $line === '' ? $word : $line . ' ' . $word;
            if (self::textWidth($candidate, $size, $bold) > $width && $line !== '') {
                $this->text($line, $x, $cursorY, $size, $bold, $color);
                $line = $word;
                $cursorY -= $lineHeight;
            } else {
                $line = $candidate;
            }
        }
        if ($line !== '') {
            $this->text($line, $x, $cursorY, $size, $bold, $color);
            $cursorY -= $lineHeight;
        }
        return $cursorY;
    }

    public function line(float $x1, float $y1, float $x2, float $y2, float $width = 0.6, array $color = [0.83, 0.81, 0.77]): void
    {
        $this->content .= sprintf(
            "%.3F %.3F %.3F RG %.2F w %.2F %.2F m %.2F %.2F l S\n",
            $color[0],
            $color[1],
            $color[2],
            $width,
            $x1,
            $y1,
            $x2,
            $y2
        );
    }

    public function rect(float $x, float $y, float $width, float $height, array $color = [0.98, 0.97, 0.95]): void
    {
        $this->content .= sprintf(
            "%.3F %.3F %.3F rg %.2F %.2F %.2F %.2F re f\n",
            $color[0],
            $color[1],
            $color[2],
            $x,
            $y,
            $width,
            $height
        );
    }

    /**
     * Carga el logo. Solo se admiten JPEG y PNG porque no hay GD disponible
     * en la mayoría de hostings compartidos.
     */
    public function image(string $path): ?array
    {
        if (!is_file($path)) {
            return null;
        }
        $info = @getimagesize($path);
        if (!is_array($info) || $info[0] <= 0 || $info[1] <= 0) {
            return null;
        }
        $data = @file_get_contents($path);
        if ($data === false) {
            return null;
        }
        $mime = (string) ($info['mime'] ?? '');
        if ($mime === 'image/jpeg') {
            $this->image = [
                'width' => (int) $info[0],
                'height' => (int) $info[1],
                'filter' => 'DCTDecode',
                'data' => $data,
            ];
            return $this->image;
        }
        if ($mime === 'image/png') {
            if (!function_exists('gzuncompress')) {
                return null;
            }
            $decoded = self::decodePng($data);
            if ($decoded === null) {
                return null;
            }
            $this->image = [
                'width' => $decoded['width'],
                'height' => $decoded['height'],
                'filter' => 'FlateDecode',
                'data' => gzcompress($decoded['rgb'], 9),
            ];
            // Sin zlib no se puede recomprimir el mapa de bits; se omite el logo.
            if ($this->image['data'] === false) {
                $this->image = null;
                return null;
            }
            return $this->image;
        }
        return null;
    }

    public function drawImage(float $x, float $y, float $width, float $height): void
    {
        if ($this->image === null) {
            return;
        }
        $this->content .= sprintf("q %.2F 0 0 %.2F %.2F %.2F cm /Im1 Do Q\n", $width, $height, $x, $y);
    }

    public function output(): string
    {
        $pages = $this->pages;
        $pages[] = $this->content;
        $pageCount = max(1, count($pages));
        $objects = [];

        $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
        $pageStart = $this->image !== null ? 6 : 5;
        $kids = [];
        for ($i = 0; $i < $pageCount; $i++) {
            $kids[] = ($pageStart + $i * 2) . ' 0 R';
        }
        $objects[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . $pageCount . ' >>';
        $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
        $objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

        $next = 5;
        $imageRef = null;
        if ($this->image !== null) {
            $imageRef = $next;
            $objects[$next] = '<< /Type /XObject /Subtype /Image /Width ' . $this->image['width']
                . ' /Height ' . $this->image['height'] . ' /ColorSpace /DeviceRGB /BitsPerComponent 8'
                . ' /Filter /' . $this->image['filter'] . ' /Length ' . strlen($this->image['data']) . " >>\nstream\n"
                . $this->image['data'] . "\nendstream";
            $next++;
        }

        foreach ($pages as $index => $stream) {
            $pageId = $next++;
            $contentId = $next++;
            $resource = '<< /Font << /F1 3 0 R /F2 4 0 R >>';
            if ($imageRef !== null) {
                $resource .= ' /XObject << /Im1 ' . $imageRef . ' 0 R >>';
            }
            $resource .= ' >>';
            $objects[$pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '
                . sprintf('%.2F %.2F', self::PAGE_WIDTH, self::PAGE_HEIGHT)
                . '] /Resources ' . $resource . ' /Contents ' . $contentId . ' 0 R >>';
            if (function_exists('gzcompress')) {
                $data = gzcompress($stream, 6);
                $objects[$contentId] = '<< /Length ' . strlen($data) . " /Filter /FlateDecode >>\nstream\n"
                    . $data . "\nendstream";
            } else {
                $objects[$contentId] = '<< /Length ' . strlen($stream) . ">>\nstream\n"
                    . $stream . "\nendstream";
            }
        }

        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [];
        foreach ($objects as $id => $body) {
            $offsets[$id] = strlen($pdf);
            $pdf .= $id . " 0 obj\n" . $body . "\nendobj\n";
        }
        $xref = strlen($pdf);
        $maxId = max(array_keys($objects));
        $pdf .= 'xref' . "\n0 " . ($maxId + 1) . "\n";
        for ($i = 0; $i <= $maxId; $i++) {
            $pdf .= isset($offsets[$i]) ? sprintf("%010d 00000 n \n", $offsets[$i]) : "0000000000 65535 f \n";
        }
        $pdf .= 'trailer' . "\n<< /Size " . ($maxId + 1) . ' /Root 1 0 R >>' . "\nstartxref\n" . $xref . "\n%%EOF\n";

        return $pdf;
    }

    private function encode(string $text): string
    {
        $converted = function_exists('iconv')
            ? @iconv('UTF-8', 'Windows-1252//TRANSLIT', $text)
            : $text;
        if ($converted === false) {
            $converted = preg_replace('/[^\x20-\x7E]/', '?', $text) ?? '';
        }
        return str_replace(['\\', '(', ')', "\r", "\n"], ['\\\\', '\\(', '\\)', ' ', ' '], $converted);
    }

    public static function textWidth(string $text, float $size, bool $bold = false): float
    {
        $length = 0.0;
        $factor = $bold ? 1.02 : 1.0;
        $chars = preg_split('//u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        foreach ($chars as $char) {
            $code = strlen($char) === 1 ? ord($char) : 200;
            if ($char === ' ') {
                $length += 0.278;
            } elseif ($code >= 48 && $code <= 57) {
                $length += 0.556;
            } elseif ($char === '.' || $char === ',' || $char === ':') {
                $length += 0.278;
            } elseif ($char === '€') {
                $length += 0.556;
            } elseif ($code >= 65 && $code <= 90) {
                $length += 0.66;
            } elseif ($char === '%') {
                $length += 0.889;
            } else {
                $length += 0.5;
            }
        }
        return $length * $size * $factor;
    }

    /**
     * Decodifica un PNG de 8 bits (RGB, RGBA, escala de grises o paleta) y
     * devuelve píxeles RGB para incrustarlos como imagen FlateDecode.
     */
    private static function decodePng(string $data): ?array
    {
        if (substr($data, 0, 8) !== "\x89PNG\r\n\x1a\n") {
            return null;
        }
        $offset = 8;
        $width = $height = $bitDepth = $colorType = 0;
        $palette = '';
        $idat = '';
        $length = strlen($data);
        while ($offset + 8 <= $length) {
            $chunkLength = unpack('N', substr($data, $offset, 4))[1] ?? 0;
            $type = substr($data, $offset + 4, 4);
            $chunk = substr($data, $offset + 8, $chunkLength);
            $offset += 12 + $chunkLength;
            if ($type === 'IHDR') {
                $header = unpack('Nwidth/Nheight/Cbit/Ccolor/Ccompression/Cfilter/Cinterlace', $chunk);
                if (!is_array($header)) {
                    return null;
                }
                $width = (int) $header['width'];
                $height = (int) $header['height'];
                $bitDepth = (int) $header['bit'];
                $colorType = (int) $header['color'];
                if ($bitDepth !== 8 || $width <= 0 || $height <= 0 || $width * $height > 16000000) {
                    return null;
                }
            } elseif ($type === 'PLTE') {
                $palette = $chunk;
            } elseif ($type === 'IDAT') {
                $idat .= $chunk;
            } elseif ($type === 'IEND') {
                break;
            }
        }

        $channels = match ($colorType) {
            2 => 3,
            6 => 4,
            0 => 1,
            3 => 1,
            default => 0,
        };
        if ($channels === 0 || $idat === '') {
            return null;
        }
        $raw = @gzuncompress($idat);
        if ($raw === false) {
            return null;
        }
        $stride = $width * $channels;
        if (strlen($raw) < ($stride + 1) * $height) {
            return null;
        }

        $previous = array_fill(0, $stride, 0);
        $rgb = '';
        $position = 0;
        for ($row = 0; $row < $height; $row++) {
            $filter = ord($raw[$position++]);
            $line = array_values(unpack('C*', substr($raw, $position, $stride)) ?: []);
            $position += $stride;
            for ($i = 0; $i < $stride; $i++) {
                $left = $i >= $channels ? $line[$i - $channels] : 0;
                $up = $previous[$i] ?? 0;
                $upLeft = $i >= $channels ? ($previous[$i - $channels] ?? 0) : 0;
                $value = $line[$i] ?? 0;
                $line[$i] = match ($filter) {
                    1 => ($value + $left) & 0xFF,
                    2 => ($value + $up) & 0xFF,
                    3 => ($value + intdiv($left + $up, 2)) & 0xFF,
                    4 => ($value + self::paeth($left, $up, $upLeft)) & 0xFF,
                    default => $value,
                };
            }
            $previous = $line;

            for ($x = 0; $x < $width; $x++) {
                $base = $x * $channels;
                if ($colorType === 2) {
                    $rgb .= chr($line[$base]) . chr($line[$base + 1]) . chr($line[$base + 2]);
                } elseif ($colorType === 6) {
                    $alpha = $line[$base + 3] / 255;
                    $rgb .= chr((int) round($line[$base] * $alpha + 255 * (1 - $alpha)))
                        . chr((int) round($line[$base + 1] * $alpha + 255 * (1 - $alpha)))
                        . chr((int) round($line[$base + 2] * $alpha + 255 * (1 - $alpha)));
                } elseif ($colorType === 0) {
                    $gray = $line[$base];
                    $rgb .= chr($gray) . chr($gray) . chr($gray);
                } else {
                    $index = $line[$base] * 3;
                    if ($index + 2 >= strlen($palette)) {
                        $rgb .= "\xFF\xFF\xFF";
                    } else {
                        $rgb .= $palette[$index] . $palette[$index + 1] . $palette[$index + 2];
                    }
                }
            }
        }

        return ['width' => $width, 'height' => $height, 'rgb' => $rgb];
    }

    private static function paeth(int $a, int $b, int $c): int
    {
        $p = $a + $b - $c;
        $pa = abs($p - $a);
        $pb = abs($p - $b);
        $pc = abs($p - $c);
        if ($pa <= $pb && $pa <= $pc) {
            return $a;
        }
        return $pb <= $pc ? $b : $c;
    }
}
