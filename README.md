# Finanzas CR

Aplicación Android de finanzas personales, **100 % offline**, hecha con React Native, Expo, TypeScript, Expo Router y SQLite local. No usa Firebase, Supabase, servidores ni APIs externas: todos los datos viven en el teléfono.

![Stack](https://img.shields.io/badge/Expo-SDK%2058-000?logo=expo) ![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript) ![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite)

## Funciones

- **Panel principal**: saldo disponible por moneda, ingresos y gastos del mes, dinero prestado, dinero que debo, balance mensual, comparación con el mes anterior, gráfico de gastos por categoría, últimos movimientos y acciones rápidas.
- **Gastos e ingresos**: monto, moneda (CRC o USD), categoría, descripción, fecha (hoy por defecto, editable), hora opcional, método de pago, cuenta, notas. Categorías por defecto y categorías propias (crear, editar, borrar).
- **Dinero prestado** (me deben): persona, monto, moneda, fecha del préstamo, fecha esperada de pago, motivo, notas y estado (Pendiente, Parcialmente pagado, Pagado, Vencido). Abonos parciales con fecha propia. Cálculo automático de original, abonado y pendiente. Historial por persona.
- **Dinero que debo** (debo): módulo independiente con acreedor, monto, moneda, fecha, vencimiento, abonos, saldo pendiente, estado y notas. La app separa con claridad "me deben" de "debo".
- **Cuentas y billeteras**: efectivo, Banco Nacional, Banco de Costa Rica, BAC, ahorros y cuentas propias. Saldo inicial y saldo actual. Transferencias entre cuentas que **no** cuentan como ingreso ni gasto. Transferencias entre monedas con tipo de cambio aplicado.
- **Monedas CRC (₡) y USD ($)**: saldos separados, nunca se suman directamente. Tipo de cambio manual en Ajustes. Saldo consolidado en CRC o USD con el tipo configurado, sin internet.
- **Historial**: filtros por día, semana, mes, año, rango de fechas, tipo, categoría, moneda, persona y cuenta. Búsqueda sin distinción de acentos. Orden: más recientes primero.
- **Estadísticas**: gráficos de gastos por categoría, gastos diarios, semanales y mensuales, ingresos contra gastos, evolución del saldo, dinero prestado, dinero recuperado y deudas pendientes. Vista mensual y anual.
- **Presupuestos**: monto mensual por categoría con gasto, disponible y porcentaje consumido, con alertas cerca del límite o sobre el límite.
- **Seguridad**: PIN de 4 dígitos, huella o rostro si el teléfono lo permite, bloqueo automático por inactividad (1, 5, 15 o 30 minutos), credenciales en `expo-secure-store` y permisos Android mínimos.
- **Respaldo**: copia local cifrada con contraseña (PBKDF2 + AES-256), restauración con confirmación y exportación CSV compatible con Excel (UTF-8 con BOM, separador `;`, coma decimal, fechas `dd/mm/aaaa`). Restablecer datos con confirmación.
- **Interfaz**: estilo banco minimalista, tarjetas redondeadas, sombras suaves, tema oscuro por defecto y tema claro.

## Tecnologías

| Capa | Herramienta | Versión |
| --- | --- | --- |
| Marco | Expo SDK | ~58.1.5 |
| Navegación | Expo Router | ~58.1.2 |
| Runtime | React Native | 0.88.2 |
| UI | React | 19.3.0 |
| Lenguaje | TypeScript | ~6.0.3 |
| Base de datos | expo-sqlite | ~58.0.20 |
| Gráficos | react-native-svg | 15.16.0 |
| Seguridad | expo-secure-store, expo-local-authentication, expo-crypto | SDK 58 |
| Cifrado de respaldo | crypto-js (AES-256-CBC + PBKDF2) | ^4.2.0 |
| Pruebas | node:test con tsx | ^4.23.18 |

No hay servicios externos, cuentas en la nube ni conexión a internet obligatoria.

## Estructura del proyecto

```
src/
  app/            Rutas de Expo Router (pantallas y pestañas)
  components/     Componentes reutilizables (tarjetas, botones, gráficos, filas)
  context/        AppProvider (tema, ajustes) y SecurityProvider (PIN, bloqueo)
  db/             SQLite: esquema, migraciones, repositorios y respaldo
  domain/         Lógica pura: dinero, fechas, finanzas, estadísticas, CSV
  hooks/          useQuery y utilidades
  utils/          Cifrado y navegación
tests/            Pruebas de la lógica del dominio
assets/images/    Icono y splash
```

### Modelo de datos

Una sola tabla `transactions` actúa como libro mayor. Cada fila tiene un tipo:

`income`, `expense`, `transfer`, `loan_out`, `loan_in`, `payment_in`, `payment_out`.

- Cada deuda tiene exactamente un movimiento `loan_out` (me deben) o `loan_in` (debo).
- Cada abono tiene exactamente un movimiento `payment_in` o `payment_out`, enlazado al abono.
- Una transferencia es una sola fila con cuenta origen, cuenta destino, monto destino y tipo de cambio.
- Los ingresos y gastos del mes solo cuentan filas `income` y `expense`.
- Todos los montos se guardan como enteros en unidades menores (×100), sin errores de punto flotante.
- Las migraciones están versionadas en `src/db/schema.ts`.

## Instalación y ejecución

Requisitos: Node.js 20 o superior, npm y, para Android, Expo Go o un emulador/dispositivo.

```bash
git clone <URL-del-repositorio>
cd finanzas-cr
npm install
npm start          # servidor de desarrollo de Expo
npm run android    # abre la app en un emulador o dispositivo Android
```

Otros comandos:

```bash
npm test           # pruebas de la lógica de dominio
npm run typecheck  # verificación de tipos de TypeScript
npm run lint       # ESLint con configuración de Expo
```

## Descargar el APK

La primera versión está publicada en GitHub Releases:

**https://github.com/Kenneth250819/finanzas-cr/releases/latest**

1. Abre el enlace en el navegador del teléfono Android.
2. Descarga `finanzas-cr-1.0.0.apk`.
3. Toca el archivo descargado y permite la instalación desde esa fuente.
4. Instala y abre la app. No necesita Expo Go ni computadora.

## Generar el APK

La app usa el paquete Android `com.finanzascr.app`, versión `1.0.0` y `versionCode` 1. El perfil `production` de `eas.json` genera un APK instalable.

### Opción 1: EAS Build (en la nube de Expo)

1. Crea una cuenta gratuita en [expo.dev](https://expo.dev) e instala la CLI:

   ```bash
   npm install -g eas-cli
   eas login
   ```

2. Enlaza el proyecto (solo la primera vez):

   ```bash
   eas init
   ```

   Copia el `projectId` que genera en `app.json` si la CLI lo pide.

3. Compila:

   ```bash
   eas build -p android --profile production
   ```

4. Al terminar, EAS entrega un enlace de descarga del archivo `.apk`. Pásalo al teléfono e instálalo (permite "Instalar apps desconocidas" para el navegador o el gestor de archivos). Disfruta la app sin servidor ni computadora.

### Opción 2: Compilación local

Requisitos: Android Studio con SDK, JDK 17 y `ANDROID_HOME` configurado.

```bash
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

El APK queda en `android/app/build/outputs/apk/release/app-release.apk`. Para firmar con tu propia clave, configura `android/gradle.properties` o genera un keystore con `keytool` y pásalo a EAS como credencial. La carpeta `android/` está en `.gitignore` porque se regenera con `prebuild`.

## Actualizaciones sin perder los datos

Los datos se guardan en la base SQLite privada de la app. Para publicar una nueva versión:

1. Sube `version` en `app.json` (por ejemplo `1.0.1`) y aumenta `android.versionCode` en 1.
2. Si cambias el esquema, agrega una migración nueva en `src/db/schema.ts` **sin borrar** las anteriores.
3. Compila un APK nuevo con el mismo paquete `com.finanzascr.app` y la misma clave de firma.
4. Instala el APK nuevo sobre el anterior. Android conserva la base de datos y los ajustes.

Si cambias el paquete o la clave de firma, Android trata la app como otra aplicación y se pierden los datos. Antes de actualizar, exporta un respaldo cifrado desde **Ajustes → Respaldo**.

## Respaldo y restauración

- **Exportar respaldo**: pide una contraseña, cifra la base completa y comparte el archivo `.json` por el menú de Android (correo, Drive, archivos, etc.). Sin la contraseña no se puede leer.
- **Restaurar**: elige el archivo, escribe la contraseña y confirma. La app reemplaza los datos actuales.
- **Exportar CSV**: genera un archivo para Excel con todos los movimientos.
- **Restablecer**: borra los datos locales y vuelve a los datos iniciales. Pide confirmación.

Guarda los respaldos fuera del teléfono. No subas respaldos, bases de datos ni capturas con datos reales al repositorio.

## Seguridad y privacidad

- Ningún dato financiero sale del teléfono. La app no pide internet.
- El PIN se guarda como hash SHA-256 con sal en el almacén seguro del sistema, nunca en texto plano.
- Los respaldos usan AES-256-CBC con clave derivada por PBKDF2-SHA256 (10 000 iteraciones y sal aleatoria).
- Los permisos Android de ubicación, micrófono y almacenamiento externo están bloqueados en `app.json`.
- No se registran montos, personas ni notas en los logs.
- El repositorio ignora bases de datos, respaldos, `.env`, claves y keystores.

## Subir el proyecto a GitHub

```bash
git init
git add .
git commit -m "feat: app Finanzas CR completa y offline"
git branch -M main
git remote add origin https://github.com/<usuario>/finanzas-cr.git
git push -u origin main
```

Antes de subir, revisa `git status` para confirmar que no se cuelan `node_modules`, `.expo`, `android/`, bases de datos ni respaldos. Usa solo datos ficticios en ejemplos o capturas.

## Pruebas

`tests/domain.test.ts` cubre la lógica pura sin necesitar Android:

- Formato y lectura de montos CRC y USD, y conversión con el tipo de cambio manual.
- Rangos de fechas (día, semana, mes, año, rango personalizado).
- Estados de deuda con abonos, vencimiento y pago total.
- Efecto de cada tipo de movimiento sobre las cuentas, sin doble conteo.
- Separación de saldos por moneda y transferencias que solo mueven dinero.
- Resumen mensual que ignora transferencias, préstamos y abonos.
- Filtros del historial y búsqueda sin acentos.
- Series de estadísticas por día, semana, mes y evolución del saldo.
- CSV compatible con Excel.
- Cifrado y descifrado de respaldos con contraseña correcta e incorrecta.

```bash
npm test
```

## Licencia

Uso personal. Agrega una licencia si vas a publicar el código.
