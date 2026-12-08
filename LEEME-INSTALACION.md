# Instalación de GandiaTech CRM

Guía para poner en marcha el paquete distribuible en un hosting compartido o un
servidor propio. Si ya tienes el CRM instalado y quieres actualizarlo, salta al
apartado **Actualizar una instalación existente**.

## 1. Contenido del paquete

```
.htaccess        Reglas de Apache (seguridad, rutas y cabeceras)
index.php        Punto de entrada de la raíz: decide entre la app y el instalador
router.php       Router para el servidor embebido de PHP (solo desarrollo/pruebas)
app/             Interfaz web (HTML, CSS y JavaScript ya compilados)
api/             Front controller de la API
install/         Asistente de instalación (se autodestruye al terminar)
src/             Núcleo de la aplicación
vendor/          Dependencias de Composer (PHPMailer)
database/        Esquemas SQL de SQLite y MySQL + migraciones
config/          Configuración local (vacío salvo la plantilla de ejemplo)
data/            Base de datos, copias de seguridad y adjuntos (vacío)
LEEME.md         Esta guía
SEGURIDAD.md     Recomendaciones de endurecimiento
README.md        Descripción funcional del producto
CHANGELOG.md     Historial de versiones
LICENSE          Licencia MIT
```

## 2. Requisitos

- **PHP 8.2 o superior** (no funciona con 8.1 ni anteriores).
- Extensiones obligatorias: `pdo`, `openssl`, `fileinfo`, `session` y `json`.
- Extensiones recomendadas: `mbstring` (acentos y mayúsculas en nombres y
  búsquedas) y `sodium` (verificación de la firma de las actualizaciones, sin
  ella el comprobador del panel queda desactivado).
- Motor de base de datos: `pdo_sqlite` (opción por defecto, no requiere nada más)
  o `pdo_mysql` para MySQL/MariaDB 5.7+ / 10.3+.
- Apache con `mod_rewrite` (se incluye `.htaccess`) o Nginx.
- Permisos de escritura para el usuario de PHP en `config/` durante la
  instalación y en `data/` de forma permanente.

Comprobación rápida en el servidor:

```bash
php -v
php -m | grep -Ei 'pdo|sqlite|mysql|openssl|mbstring|fileinfo|sodium'
```

## 3. Subir los archivos

1. Descomprime el ZIP en tu ordenador.
2. Sube el **contenido** de `gandiatech-crm-basico-X.Y.Z/` (no la carpeta) a la
   raíz del dominio o subdominio, por FTP/SFTP o con el gestor de archivos del
   hosting.
3. La instalación está pensada para la **raíz de un dominio o subdominio**. Para
   publicarla en una subcarpeta (`/crm`, `/apps/crm`…), genera el paquete con
   `./empaquetar-subcarpeta.sh /crm` desde el repositorio: reescribe las URLs del
   frontend, el `.htaccess` y añade `LEEME-SUBCARPETA.md`.

### Permisos recomendados

```bash
find . -type d -exec chmod 755 {} \;
find . -type f -exec chmod 644 {} \;
chmod 775 config
chmod 775 data
```

El instalador crea `config/config.php` con permisos `0640`. En la mayoría de
hostings compartidos basta con que `config/` y `data/` pertenezcan al mismo
usuario que ejecuta PHP.

## 4. Ejecutar el asistente

1. Abre `https://tu-dominio/install/` (o `https://tu-dominio/crm/install/` si el
   CRM está en una subcarpeta). Mientras no exista `config/config.php`, la raíz
   redirige automáticamente ahí.
2. **Paso 1 — Entorno.** El asistente mide el servidor antes de tocar nada:
   versión de PHP, extensiones cargadas, permisos reales de escritura en
   `config/` y `data/`, límites de subida y memoria, reescritura de URLs y
   estado de HTTPS. Cada punto aparece con un icono:
   - **verde**: correcto;
   - **ámbar**: aviso, se puede instalar pero conviene revisarlo;
   - **rojo**: bloqueante, y el botón *Continuar* queda desactivado.

   Cuando algo está en rojo, el propio aviso explica cómo resolverlo (panel del
   hosting, `php.ini`, permisos o reglas del servidor). Tras corregirlo, pulsa
   *Volver a comprobar*. El desplegable **Datos técnicos** reúne versión, rutas y
   contexto del servidor para copiarlo en un soporte.

   Si el servidor no cumple la versión mínima de PHP, no verás un error 500: la
   aplicación muestra una página con la versión detectada y cómo cambiarla.
3. **Paso 2 — Base de datos.** Solo se ofrecen los controladores disponibles en
   el servidor.
   - *SQLite*: no hay que configurar nada; el fichero se crea en
     `data/crm.sqlite`. Puedes indicar otra ruta relativa dentro de la instalación.
   - *MySQL/MariaDB*: introduce host, puerto, nombre de la base de datos, usuario y
     contraseña. Crea antes la base de datos y un usuario con permisos sobre ella
     (por ejemplo con `utf8mb4_unicode_ci`). El asistente prueba la conexión antes
     de continuar.
4. **Paso 3 — Empresa y administrador**: nombre de la empresa, nombre, correo y
   contraseña del administrador. La contraseña debe tener **entre 12 y 72
   caracteres** y no puede contener el correo ni el nombre del usuario.
5. **Paso 4 — Instalar**: se crean las tablas, el usuario administrador y la
   configuración.

Al terminar, el instalador **borra su propia carpeta** `install/`. Si por
permisos no pudo hacerlo, elimínala tú por FTP: dejarla accesible no permite
reinstalar (la configuración ya existe), pero no aporta nada.

Accede al CRM en `https://tu-dominio/app/`.

### Probar en local con `php -S`

```bash
cd gandiatech-crm-basico-X.Y.Z
php -S 127.0.0.1:8002 router.php
```

Abre `http://127.0.0.1:8002/install/`. El router reproduce las reglas de
`.htaccess`; sin él (`php -S` apuntando directamente a la carpeta), `/api/…` y
las rutas de la app no funcionan. El paso de entorno detecta el servidor
embebido y avisa si no se está usando el router. En local, el aviso de HTTPS es
normal y no bloquea la instalación.

## 5. Comprobar que la instalación es correcta

- `https://tu-dominio/api/health` debe responder
  `{"ok":true,"data":{"status":"ok","version":"1.0.1",...}}`.
- `https://tu-dominio/app/` muestra la pantalla de acceso.
- El inicio de sesión con el administrador creado funciona y el panel carga datos.
- En **Configuración → Correo** puedes configurar el SMTP y enviar una prueba.

## 6. Nginx

El paquete incluye reglas para Apache. En Nginx, el bloque equivalente mínimo es:

```nginx
server {
    listen 443 ssl;
    server_name crm.example.com;
    root /var/www/crm;
    index index.php;

    # Carpetas privadas: nunca accesibles por HTTP.
    location ~ ^/(src|vendor|config|data|database|install)(/|$) { deny all; }

    # Ficheros sensibles.
    location ~* \.(md|sql|sqlite|sqlite3|log|ini|sh|bak|phar)$ { deny all; }
    location ~ /\. { deny all; }

    location /api/ {
        try_files $uri /api/index.php?$query_string;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root/api/index.php;
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
    }

    location / {
        try_files $uri $uri/ =404;
    }

    location ~ \.php$ {
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
    }
}
```

Con Nginx, `install/` no se autoprotege: bórrala tras instalar.

## 7. Configuración manual (sin asistente)

Si necesitas preparar la instalación por adelantado:

1. Copia `config/config.example.php` a `config/config.php`.
2. Genera una clave propia:
   `php -r "echo bin2hex(random_bytes(32));"`
3. Sustituye el valor de `app_key` por esa clave y ajusta `db`:

```php
return [
    'app_key' => 'la-clave-de-64-caracteres-hexadecimales',
    'app_url' => 'https://crm.example.com',
    'debug' => false,
    'installed' => true,
    'db' => [
        'driver' => 'sqlite',            // o 'mysql'
        'path' => 'data/crm.sqlite',     // solo SQLite
    ],
];
```

4. Carga el esquema (`database/schema.sql` para SQLite o
   `database/schema.mysql.sql` para MySQL) e inserta el usuario administrador.
   La vía recomendada sigue siendo el asistente: crea el usuario con la política
   de contraseñas correcta y aplica las migraciones.

## 8. Actualizar una instalación existente

### Actualización en un clic (recomendada)

1. Entra como administrador y abre **Configuración → Actualizaciones**.
2. Pulsa **Actualizar ahora**, confirma con tu contraseña y espera. El CRM
   descarga solo los ficheros que cambian, hace una copia de seguridad y aplica
   las migraciones. `config/` y `data/` no se tocan.
3. Si algo falla, los ficheros anteriores se restauran automáticamente. La copia
   queda en `data/updates/backup/` y el volcado de la base de datos junto a ella.

La primera versión que incorpora el actualizador hay que instalarla una vez de
forma manual. A partir de ahí, las siguientes se pueden aplicar desde el panel.
Si el hosting no permite escribir en la carpeta del CRM, el botón no aparece y
se ofrece el paquete completo para subirlo por FTP.

Los paquetes delta son acumulados: si estás en la 1.2.0 y la última es la 1.5.0,
se descarga un único paquete 1.2.0 → 1.5.0, no una cadena de parches. Se generan
para las últimas doce etiquetas; para una versión más antigua se usa el ZIP
completo, que tampoco sobrescribe `config/` ni `data/`.

### Actualización manual

1. **Copia de seguridad** de `config/` y `data/` (o usa *Configuración → Copias
   de seguridad*).
2. Sustituye en el servidor las carpetas `app/`, `api/`, `src/`, `database/` y
   `vendor/` por las del nuevo ZIP. **No** sobrescribas `config/` ni `data/`.
3. Recarga la página: las migraciones de base de datos pendientes se aplican
   automáticamente al arrancar.
4. Alternativa: los administradores pueden descargar el paquete verificado desde
   **Configuración → Actualizaciones**, que comprueba la firma Ed25519 y el
   SHA-256 del ZIP antes de entregarlo.

El ZIP publicado incluye `latest.json`, su inventario de ficheros y los deltas
en cada Release; el panel solo acepta paquetes cuya firma y checksum coincidan.

### Requisitos del actualizador

- PHP 8.2 y extensión `sodium`.
- `ZipArchive` o `Phar` para descomprimir.
- Permisos de escritura del usuario de PHP en la carpeta del CRM, `src/`,
  `app/`, `api/`, `vendor/` y `database/`. En cPanel suele ser el propietario
  habitual de la cuenta; en un VPS con PHP-FPM puede requerir `chown`.
- Espacio libre para el paquete y la copia de seguridad.

El actualizador conserva un `.htaccess` personalizado, no vuelve a copiar
`install/` y se detiene si detecta ficheros modificados a mano. En ese caso se
puede forzar la actualización después de revisar la copia de seguridad.

## 9. Problemas frecuentes

| Síntoma | Causa habitual | Solución |
| --- | --- | --- |
| Página «Este servidor usa una versión de PHP demasiado antigua» | PHP < 8.2 | Cambia la versión de PHP del dominio en el panel del hosting (o `apt install php8.2`) |
| Error 500 al abrir `/install/` | Falta una extensión o un archivo del paquete | Revisa el paso *Entorno* del asistente: indica el punto exacto que falla |
| Un punto en rojo en el paso *Entorno* | Requisito del servidor sin cumplir | Sigue las instrucciones que aparecen bajo el aviso y pulsa *Volver a comprobar* |
| «No se pudo escribir config/config.php» | `config/` sin permisos de escritura | `chmod 775 config` y comprueba el propietario |
| «La carpeta ... no tiene permisos de escritura» | `data/` no escribible | `chmod 775 data` y `data/uploads` |
| La raíz redirige siempre a `/install/` | No se creó `config/config.php` | Repite el asistente o crea la configuración manualmente. El `index.php` decide con rutas reales de PHP, así que no depende de `%{DOCUMENT_ROOT}` |
| `/install/` redirige a `/app/` | Ya hay configuración | Es el comportamiento normal; elimina `install/` si quedó |
| Error 404 en `/api/...` | `mod_rewrite` desactivado | Actívalo en Apache o usa el bloque Nginx de arriba |
| CSS o JS no cargan en una subcarpeta | `RewriteBase /` no coincide | Ajusta `RewriteBase` y las redirecciones de `.htaccess`, o instala en un subdominio |
| Conexión MySQL rechazada | Credenciales o privilegios | Verifica usuario/contraseña y `GRANT` sobre la base de datos |
| El comprobador de actualizaciones falla | Falta `sodium` o no hay salida HTTPS | Activa `sodium`; el CRM exige HTTPS para consultar el manifiesto |
| Correos no enviados | SMTP mal configurado | Revisa host, puerto, cifrado y credenciales en Configuración → Correo |

## 10. Después de instalar

- Sirve el CRM **solo por HTTPS** y comprueba que `Strict-Transport-Security` se
  envía correctamente.
- Confirma que `config/` y `data/` no son accesibles desde el navegador
  (`https://tu-dominio/config/config.php` debe dar 403 o 404).
- Elimina `install/` si el asistente no lo hizo.
- Revisa **Configuración → Estados de leads**: el embudo por defecto tiene seis
  estados (Nuevo, Contactado, Cualificado, Negociación, Ganado y Perdido) y cada
  uno incluye una descripción de ayuda que puedes adaptar a tu equipo.
- Programa copias de seguridad periódicas y prueba una restauración.

Para reportar un problema de seguridad, sigue el canal privado indicado en
`SECURITY.md`. No publiques detalles en issues abiertos.
