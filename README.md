# Taller. Integración de una aplicación web con Oracle Autonomous Database, Python y Docker - Karla Daniela Ramirez Ortegon 20B

**Caso:** EcoRed Circular | **Nivel:** segundo semestre de Ingeniería de Software | **Duración estimada:** 2 horas, con herramientas instaladas.

<img width="596" height="335" alt="image" src="https://github.com/user-attachments/assets/81c05566-e194-4b17-85a2-442086d700bf" />

## Objetivo

Registrar y consultar empresas y materiales desde una aplicación web conectada a Oracle Autonomous Database, probarla desde VS Code y ejecutarla en Docker Desktop.

## Arquitectura

```mermaid
flowchart TD
    U[Navegador] --> F[Frontend HTML CSS JavaScript]
    subgraph Aplicación / contenedor Docker
        F --> B[Backend Python Flask]
    end
    B -->|TLS| O[(Oracle Autonomous Database)]
```

Frontend base: [EcoRed estática](https://github.com/adanbeltran/ecored-estatica). El frontend y backend se ejecutan juntos; la base de datos permanece en OCI. La pantalla de acceso es una simulación: usa datos ficticios.

## Requisitos

- Cuenta OCI con acceso a Autonomous Database.
- Windows, VS Code, Git, Python 3.12, Docker Desktop e Internet.
- Repositorio `ecored-oracle` publicado por el docente.

## Fase 1. Crear la base de datos en Oracle Cloud

### Paso 1.1. Crear la instancia Autonomous Database

1. Ingresa a https://cloud.oracle.com/ y busca **Autonomous Database** (también puede aparecer como Autonomous AI Database).
2. Selecciona **Create Autonomous Database** y el compartimento de trabajo.
3. Configura:

| Parámetro | Valor |
|---|---|
| Display name | EcoRed |
| Database name | ECORED |
| Workload type | Transaction Processing |
| Deployment | Serverless |
| Always Free | Activar si está disponible |
| Administrator | ADMIN |
| Password | Contraseña propia |

Si Always Free no está disponible en la región principal de la cuenta, utiliza una instancia proporcionada por el docente. No contrates recursos de pago sin autorización.

### Paso 1.2. Configurar el acceso a la base de datos

Durante la creación, o posteriormente desde **Network / Edit** o **More actions / Update network access**:

1. Selecciona **Secure access from allowed IPs and VCNs only**.
2. Desactiva **Require mutual TLS (mTLS) authentication**, o habilita TLS sin wallet.
4. Crea la instancia o guarda los cambios. Cuando el estado sea **Available**, verifica que el acceso por TLS esté habilitado y que la lista de acceso esté activa.

> 🎥 **Video de apoyo:** Creación Oracle Autonomous Database.
>
> [Ver video del procedimiento (5 minutos)](https://www.loom.com/share/aa692b26fb5541aa9f5384c66d478923)


### Paso 1.3. Crear el usuario de la aplicación

En la instancia selecciona **Database Actions > SQL**. Ingresa como ADMIN. Ejecuta las siguientes sentencias con **Run Script** (reemplaza la contraseña de ejemplo por una propia, robusta, sin espacios, comillas, # ni $ para facilitar la configuración del taller):

```sql
CREATE USER ecored IDENTIFIED BY "REEMPLAZAR_CONTRASENA";
GRANT CREATE SESSION, CREATE TABLE TO ecored;
ALTER USER ecored QUOTA 20M ON DATA;
```

ADMIN se utiliza solamente para preparar el usuario y sus permisos. ECORED será propietario de sus tablas y el usuario de conexión de Python.

### Paso 1.4. Habilitar el acceso web de ECORED

Sin cerrar la sesión de ADMIN, abre **Administration > Database Users** en Database Actions. Localiza ECORED, edita el usuario, activa **Web Access** y guarda. Verifica que aparezca **REST Enabled** y copia la URL de acceso que aparece en la tarjeta del usuario.

> 🎥 **Video de apoyo:** Creación Usuario Ecored y activar acceso web.
>
> [Ver video del procedimiento (5 minutos)](https://www.loom.com/share/c318aa37f94a4083a7c1ba9152fd332a)


### Paso 1.5. Conectarse como ECORED

Cierra la sesión de ADMIN. Abre la URL copiada e ingresa con el usuario ECORED y su contraseña. Selecciona **SQL** y ejecuta:

```sql
SELECT USER FROM DUAL;
```

El resultado debe ser `ECORED`. No continúes si aparece `ADMIN`.

### Paso 1.6. Crear las tablas del modelo relacional

Una empresa puede publicar varios materiales. Cada publicación pertenece a una empresa.

```mermaid
erDiagram
    EMPRESAS ||--o{ MATERIALES : publica
    EMPRESAS {
        NUMBER id_empresa PK
        VARCHAR2 nombre
        VARCHAR2 nit UK
        VARCHAR2 ciudad
        VARCHAR2 sector
    }
    MATERIALES {
        NUMBER id_material PK
        NUMBER id_empresa FK
        VARCHAR2 tipo_material
        NUMBER cantidad
        VARCHAR2 unidad
        VARCHAR2 ubicacion
    }
```

En la hoja SQL de ECORED, ejecuta el siguiente script con **Run Script**. Las tablas se crearán en su propio esquema.

```sql
CREATE TABLE empresas (
    id_empresa NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR2(120 CHAR) NOT NULL,
    nit VARCHAR2(30 CHAR) NOT NULL UNIQUE,
    ciudad VARCHAR2(80 CHAR) NOT NULL,
    sector VARCHAR2(80 CHAR) NOT NULL
);

CREATE TABLE materiales (
    id_material NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_empresa NUMBER NOT NULL,
    tipo_material VARCHAR2(80 CHAR) NOT NULL,
    cantidad NUMBER NOT NULL CHECK (cantidad > 0),
    unidad VARCHAR2(30 CHAR) NOT NULL,
    ubicacion VARCHAR2(120 CHAR) NOT NULL,
    CONSTRAINT fk_material_empresa FOREIGN KEY (id_empresa)
        REFERENCES empresas (id_empresa)
);
```

Las claves primarias identifican los registros. La clave foránea garantiza que cada material pertenezca a una empresa existente. Oracle genera los identificadores automáticamente.

### Paso 1.7. Verificar las tablas

```sql
SELECT * FROM empresas;
SELECT * FROM materiales;
```

Al principio estarán vacías. Comprueba también que pertenecen al usuario conectado:

```sql
SELECT table_name FROM user_tables
WHERE table_name IN ('EMPRESAS', 'MATERIALES');
```

> 🎥 **Video de apoyo:** Login con usuario ECORED y Creación de tablas.
>
> [Ver video del procedimiento (5 minutos)](https://www.loom.com/share/4d4c8fd35ecb4fa19491d29dca44240f)

## Fase 2. Clonar el código fuente

### Paso 2.1. Clonar el repositorio

En PowerShell (terminal de VS Code), una vez publicado por el docente:

```powershell
git clone https://github.com/adanbeltran/ecored-oracle.git
cd ecored-oracle
code .
```

### Paso 2.2. Identificar los archivos

```text
ecored-oracle/
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── app.py
├── requirements.txt
├── .env.example
├── .gitignore
└── .dockerignore
```

`frontend/` contiene la interfaz; `app.py` contiene el backend; `requirements.txt` contiene las dependencias. No se requiere programar el frontend ni el backend.

## Fase 3. Configurar la conexión a Oracle

### Paso 3.1. Obtener la cadena de conexión

En la instancia de OCI, selecciona **Database connection**. En **TLS authentication**, selecciona **TLS** (no Mutual TLS). Copia la cadena completa del servicio `ecored_low` (o el servicio LOW mostrado por OCI), sin el nombre del alias ni el signo igual que lo separa del descriptor. Debe ser el descriptor que empieza por `(description=`. No necesitas descargar un wallet.

### Paso 3.2. Crear el archivo de variables de entorno

```powershell
Copy-Item .env.example .env
```

Abre `.env` y reemplaza los valores de ejemplo:

```dotenv
DB_USER=ECORED
DB_PASSWORD=REEMPLAZAR
DB_DSN=REEMPLAZAR_CON_CADENA_TLS
```

Pega el descriptor TLS completo en una sola línea y sin comillas externas. Usa la contraseña del usuario ECORED, no la de ADMIN. No publiques `.env` ni lo muestres en el video.

## Fase 4. Ejecutar y probar desde VS Code

### Paso 4.1. Instalar las dependencias

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

### Paso 4.2. Ejecutar el backend

```powershell
.\.venv\Scripts\python.exe app.py
```

Abre http://localhost:5000/api/estado. El resultado esperado es:

```json
{"esquema":"ECORED","estado":"ok"}
```

Si falla, verifica la IP autorizada, el estado Available, la cadena TLS y las credenciales.

### Paso 4.3. Registrar una empresa

Abre http://localhost:5000, utiliza el acceso simulado y registra:

| Campo | Valor |
|---|---|
| Nombre | Reciclar Bogotá |
| NIT | 900123456-1 |
| Ciudad | Bogotá |
| Sector | Reciclaje |

Pulsa **Guardar empresa**.

### Paso 4.4. Registrar un material

En Materiales registra:

| Campo | Valor |
|---|---|
| Empresa | Reciclar Bogotá |
| Tipo de material | Cartón |
| Cantidad | 80 |
| Unidad | kg |
| Ubicación | Bodega principal |

Pulsa **Guardar publicación**.

### Paso 4.5. Verificar la información en Oracle

En Database Actions, ingresa con ECORED y ejecuta:

```sql
SELECT * FROM empresas;
SELECT * FROM materiales;
```

Comprueba la relación entre ambas tablas:

```sql
SELECT e.nombre, m.tipo_material, m.cantidad, m.unidad
FROM empresas e
JOIN materiales m ON e.id_empresa = m.id_empresa;
```

Detén el backend con `Ctrl+C`.

## Fase 5. Construir y ejecutar el contenedor Docker

### Paso 5.1. Crear el Dockerfile

En la carpeta principal crea un archivo `Dockerfile` sin extensión:

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
COPY frontend/ frontend/
EXPOSE 5000
CMD ["python", "app.py"]
```

`FROM` selecciona Python, `WORKDIR` establece la carpeta de trabajo, `COPY` copia archivos, `RUN` instala dependencias, `EXPOSE` documenta el puerto y `CMD` inicia el backend.

### Paso 5.2. Construir la imagen

Abre Docker Desktop y ejecuta en la terminal:

```powershell
docker build -t ecored-oracle:v1 .
docker images
```

En **Images** comprueba que aparezca `ecored-oracle:v1`.

### Paso 5.3. Ejecutar el contenedor

```powershell
docker run -d --name ecored-container -p 127.0.0.1:8080:5000 --env-file .env ecored-oracle:v1
```

`-p` conecta el puerto 8080 local con el 5000 del contenedor. `--env-file` proporciona las variables de conexión sin incorporarlas a la imagen. En Docker Desktop selecciona **Containers** y comprueba el estado del contenedor.

### Paso 5.4. Probar la aplicación

Abre http://localhost:8080. Ingresa con el acceso simulado, comprueba los registros existentes y registra otra empresa y otro material. Verifica los nuevos datos en Oracle con las consultas del paso 4.5.

### Paso 5.5. Comprobar la persistencia de los datos

```powershell
docker stop ecored-container
docker start ecored-container
```

Vuelve a abrir http://localhost:8080 y comprueba que los registros continúan disponibles.

## Evidencias

Las capturas existentes se organizaron por fase. En cada paso se describe qué se realizó, para qué se hizo, cómo se interpretó el resultado y qué se verificó.

### Fase 1. Crear la base de datos en Oracle Cloud

#### 1.1. Crear la instancia Autonomous Database

- **Procedimiento y propósito:** Se ingresó a OCI, se abrió Autonomous Database y se configuró la instancia EcoRed con el tipo de carga indicado. El propósito fue disponer de una base de datos administrada en la nube para almacenar empresas y materiales.
- **Interpretación del resultado:** La instancia en estado Available indica que está lista para configurarse y recibir conexiones.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 1.2. Configurar el acceso TLS

- **Procedimiento y propósito:** Se revisó la configuración de red y autenticación para habilitar TLS sin wallet y mantener el acceso restringido a las direcciones autorizadas. El propósito fue permitir una conexión cifrada entre Python y Oracle.
- **Interpretación del resultado:** La configuración permite usar el descriptor TLS. Se debe comprobar que la instancia esté disponible y que la regla de red permita el acceso.
- **Dificultades, causa, solución y verificación:** Si la conexión no está disponible, se debe revisar el estado de la instancia, la IP autorizada y la opción de autenticación TLS antes de continuar.

#### 1.3. Crear el usuario ECORED

- **Procedimiento y propósito:** Desde Database Actions se ejecutaron las sentencias SQL para crear ECORED y asignarle permisos de sesión y creación de tablas. El propósito fue separar el usuario de la aplicación del administrador ADMIN.
- **Interpretación del resultado:** La ejecución correcta confirma que el usuario y sus permisos quedaron creados.
- **Dificultades, causa, solución y verificación:** Si Oracle rechaza la sentencia, se debe comprobar que se esté conectado como ADMIN y que la contraseña cumpla las condiciones indicadas en el taller.

#### 1.4. Habilitar Web Access

- **Procedimiento y propósito:** En Database Users se localizó ECORED, se activó Web Access y se guardó la configuración. El propósito fue permitir que ECORED accediera a Database Actions para ejecutar SQL.
- **Interpretación del resultado:** La indicación REST Enabled y la URL disponible confirman que el acceso web quedó habilitado.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 1.5. Conectarse como ECORED

- **Procedimiento y propósito:** Se cerró la sesión de ADMIN, se abrió el acceso de ECORED y se ejecutó SELECT USER FROM DUAL. El propósito fue realizar las operaciones del taller dentro del esquema de la aplicación.
- **Interpretación del resultado:** El resultado ECORED confirma que la sesión utiliza el usuario correcto.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 1.6. Crear las tablas

- **Procedimiento y propósito:** En la sesión ECORED se ejecutó el script SQL para crear EMPRESAS y MATERIALES, con claves primarias y una clave foránea. El propósito fue establecer la estructura relacional que utiliza la aplicación.
- **Interpretación del resultado:** La ejecución sin errores confirma que Oracle creó las tablas y restricciones.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 1.7. Verificar las tablas

- **Procedimiento y propósito:** Se consultaron EMPRESAS y MATERIALES y se revisó USER_TABLES para confirmar que ambas pertenecieran al esquema conectado. El propósito fue validar la estructura antes de conectar el backend.
- **Interpretación del resultado:** Las tablas deben aparecer en el esquema ECORED. Que las consultas iniciales no devuelvan filas es normal porque aún no se han registrado datos.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.


### Fase 2. Clonar el código fuente

#### 2.1. Clonar el repositorio

- **Procedimiento y propósito:** Se ejecutó git clone con la dirección del repositorio del proyecto y luego se ingresó a la carpeta creada. El propósito fue obtener una copia local del código fuente.
- **Interpretación del resultado:** La carpeta del proyecto quedó disponible localmente para abrirla y configurarla en VS Code.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 2.2. Identificar los archivos

- **Procedimiento y propósito:** Se abrió el proyecto en VS Code y se reconocieron la carpeta frontend y los archivos del backend, dependencias y configuración. El propósito fue identificar qué componente contiene la interfaz y cuál realiza la conexión con Oracle.
- **Interpretación del resultado:** La estructura observada corresponde a la organización descrita en el taller.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.


### Fase 3. Configurar la conexión a Oracle

#### 3.1. Obtener la cadena de conexión TLS

- **Procedimiento y propósito:** En OCI se consultó Database connection, se seleccionó autenticación TLS y se copió el descriptor del servicio indicado para la aplicación. El propósito fue obtener los datos que Python necesita para comunicarse con Autonomous Database sin wallet.
- **Interpretación del resultado:** El descriptor permite configurar DB_DSN. Debe copiarse completo, en una sola línea y sin publicarlo.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 3.2. Crear el archivo de variables de entorno

- **Procedimiento y propósito:** Se copió .env.example como .env y se configuraron DB_USER, DB_PASSWORD y DB_DSN con los valores del entorno. El propósito fue mantener las credenciales y el descriptor fuera del código fuente.
- **Interpretación del resultado:** La aplicación puede leer los parámetros desde las variables de entorno. El archivo .env debe permanecer privado y no debe subirse al repositorio.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.


### Fase 4. Ejecutar y probar desde VS Code

#### 4.1. Instalar las dependencias

- **Procedimiento y propósito:** Se creó el entorno virtual de Python 3.12 y se instalaron los paquetes de requirements.txt. El propósito fue preparar las librerías necesarias para ejecutar Flask y conectarse a Oracle.
- **Interpretación del resultado:** La instalación completada permite ejecutar el backend con el intérprete del entorno virtual.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 4.2. Ejecutar el backend

- **Procedimiento y propósito:** Se inició app.py desde la terminal y se consultó el endpoint /api/estado en el navegador. El propósito fue comprobar que Flask iniciara y que la conexión con Oracle estuviera operativa.
- **Interpretación del resultado:** La respuesta con esquema ECORED y estado ok confirma que el backend responde y reconoce el esquema configurado.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 4.3. Registrar una empresa

- **Procedimiento y propósito:** Desde la interfaz web se diligenciaron los datos de una empresa de prueba y se guardó el formulario. El propósito fue comprobar la inserción de empresas desde la aplicación.
- **Interpretación del resultado:** La empresa registrada puede verificarse posteriormente mediante una consulta SQL en Oracle.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 4.4. Registrar un material

- **Procedimiento y propósito:** Se seleccionó la empresa registrada y se diligenciaron tipo de material, cantidad, unidad y ubicación. El propósito fue probar el registro de materiales y su asociación con una empresa existente.
- **Interpretación del resultado:** El registro correcto demuestra que la aplicación puede guardar materiales relacionados con una empresa.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 4.5. Verificar la información en Oracle

- **Procedimiento y propósito:** Se ejecutaron consultas sobre EMPRESAS y MATERIALES y una consulta JOIN para revisar la relación entre las tablas. El propósito fue comprobar directamente en la base de datos que los datos enviados desde la aplicación se persistieran.
- **Interpretación del resultado:** Los registros y la relación devueltos por Oracle confirman la comunicación entre interfaz, backend y base de datos.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.


### Fase 5. Construir y ejecutar el contenedor Docker

#### 5.1. Crear el Dockerfile

- **Procedimiento y propósito:** Se definió la imagen base de Python, el directorio de trabajo, la instalación de dependencias, la copia del backend y frontend y el comando de inicio. El propósito fue describir cómo empaquetar la aplicación en una imagen reproducible.
- **Interpretación del resultado:** El Dockerfile contiene las instrucciones necesarias para construir la imagen.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 5.2. Construir la imagen

- **Procedimiento y propósito:** Se ejecutó docker build con la etiqueta ecored-oracle:v1 y se revisó el listado de imágenes. El propósito fue generar una imagen con el código y las dependencias.
- **Interpretación del resultado:** La imagen aparece en Docker Desktop y en el listado de Docker, por lo que quedó disponible para crear el contenedor.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 5.3. Ejecutar el contenedor

- **Procedimiento y propósito:** Se inició el contenedor con el mapeo del puerto local y el archivo .env para suministrar las variables de conexión. El propósito fue ejecutar la aplicación aislada en Docker sin incorporar credenciales dentro de la imagen.
- **Interpretación del resultado:** El contenedor en estado activo indica que Docker pudo iniciarlo. La aplicación debe responder en el puerto local configurado.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 5.4. Probar la aplicación en Docker

- **Procedimiento y propósito:** Se abrió la aplicación desde el navegador utilizando el puerto publicado y se realizaron pruebas de consulta y registro. El propósito fue verificar que la versión contenerizada funcionara y pudiera conectarse con Oracle.
- **Interpretación del resultado:** La interfaz disponible y las operaciones de registro confirman que el contenedor atiende las solicitudes y se comunica con la base de datos.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.

#### 5.5. Comprobar la persistencia

- **Procedimiento y propósito:** Se detuvo y volvió a iniciar el contenedor y se consultó nuevamente la aplicación. El propósito fue comprobar que los datos persistieran aunque el proceso del contenedor se detuviera y reiniciara.
- **Interpretación del resultado:** Los registros continúan disponibles porque se almacenan en Autonomous Database y no únicamente dentro del contenedor.
- **Dificultades, causa, solución y verificación:** No se documentó un error adicional en este paso. Se comprobó el resultado antes de continuar.


### Dificultad encontrada y solución aplicada

Durante la configuración de la conexión desde Docker se presentó el error **ORA-01017**, relacionado con credenciales de inicio de sesión no válidas. Al revisar las variables de entorno se identificó que la contraseña estaba llegando al contenedor con comillas externas incluidas, por lo que el valor recibido no coincidía con el configurado en Oracle.

La solución fue corregir el valor en el archivo .env, dejar la contraseña sin comillas externas, recrear el contenedor para que tomara las variables corregidas y volver a probar la conexión. La verificación se realizó al comprobar que la aplicación pudo conectarse y responder correctamente desde el contenedor. Por seguridad, no se incluye la contraseña ni el descriptor de conexión.

### Uso de inteligencia artificial

Se utilizó ChatGPT como apoyo para comprender la configuración de Oracle Autonomous Database, la conexión TLS desde Python, la ejecución de la aplicación y el uso de Docker. Ante el error ORA-01017, se consultó cómo revisar las variables de entorno y se identificó el problema de las comillas externas en la contraseña.

Las sugerencias se aplicaron en el entorno local y se verificaron ejecutando los comandos, consultando el endpoint de estado, probando los formularios y revisando los registros directamente en Oracle. La inteligencia artificial se utilizó como apoyo; la ejecución y validación de los resultados se realizaron en el entorno del taller.

### Capturas organizadas por fase

#### Fase 1. Preparación de Oracle Autonomous Database

![desktop](https://github.com/user-attachments/assets/d8e9f038-2868-4ee3-afa5-f8e5b5bed18a)

![Screenshot 2026-12-02 075852](https://github.com/user-attachments/assets/f330f2fd-c3a8-4249-a5e2-ff03e42b1e29)

![Screenshot 2026-12-02 090718](https://github.com/user-attachments/assets/d02c3c22-b1b7-4ca3-9af5-c0dec1d9b4f3)

![Screenshot 2026-12-02 090815](https://github.com/user-attachments/assets/689a841e-90f4-486c-be0d-ca7fb3b0bfed)

![Screenshot 2026-12-02 091102](https://github.com/user-attachments/assets/9c98516e-1a5c-4fbf-848b-df7d33647d87)

![Screenshot 2026-12-02 091410](https://github.com/user-attachments/assets/73e82ab8-d882-40fa-8266-0d59a687c2f2)

![Screenshot 2026-12-02 091609](https://github.com/user-attachments/assets/02ab39f1-681a-4634-bfd8-dbd4d34f9aa9)

![Screenshot 2026-12-02 091628](https://github.com/user-attachments/assets/5229fa21-8fbd-4901-849e-6d55e35f94e9)

![Screenshot 2026-12-02 092635](https://github.com/user-attachments/assets/05cf8f11-f70a-4ad9-a1a2-7764bb92eec9)

![Screenshot 2026-12-02 093254](https://github.com/user-attachments/assets/90a51c0b-7e0b-48fe-adfd-bfcc9ec79e08)

![Screenshot 2026-12-02 094503](https://github.com/user-attachments/assets/4a79a6e8-8887-4bd4-a382-d6d73588ccaf)

![Screenshot 2026-12-02 094510](https://github.com/user-attachments/assets/bb174c13-31b5-4854-8c68-a23a22badbef)

![Screenshot 2026-12-02 094515](https://github.com/user-attachments/assets/610e8150-397f-4eca-989a-b686734d8107)

![Screenshot 2026-12-02 094527](https://github.com/user-attachments/assets/2524dd0f-863d-4be4-909c-a12cf1ac65f9)

![Screenshot 2026-12-02 094620](https://github.com/user-attachments/assets/be097251-f356-4f2e-ba25-2bc06e5289b0)

![Screenshot 2026-12-02 094629](https://github.com/user-attachments/assets/9be399c1-b4de-4c17-81b8-65d28ab9d192)

![Screenshot 2026-12-02 094758](https://github.com/user-attachments/assets/49127ef4-c801-4d37-8aa4-bd7ddd40c13a)

![Screenshot 2026-12-02 094806](https://github.com/user-attachments/assets/f601ba9c-af02-48ba-814f-aee3fb53cfb2)

![Screenshot 2026-12-02 094810](https://github.com/user-attachments/assets/d85a241e-d02c-44f5-b6f3-5200c6b0e096)

![Screenshot 2026-12-02 095019](https://github.com/user-attachments/assets/5c255661-fcd4-4647-89ee-5f2af0525e4b)

![Screenshot 2026-12-02 095019](https://github.com/user-attachments/assets/8ee7239e-b249-4643-af0b-ddbbc109de26)

![Screenshot 2026-12-02 095126](https://github.com/user-attachments/assets/ed9a2b4c-ab50-43c8-83c8-daa8d7f3b20b)

![Screenshot 2026-12-02 095221](https://github.com/user-attachments/assets/167d6f8e-09ab-40bd-af51-154e7d6f6439)

![Screenshot 2026-12-02 095233](https://github.com/user-attachments/assets/4df1ff6d-4df7-424f-b561-29ca03b727ed)

#### Fase 2. Clonación y reconocimiento del proyecto

![2 1-clonar-repositorio](https://github.com/user-attachments/assets/5a7aeb91-c8b3-44ce-a55c-14e4b49e148c)

![2 2-estructura-archivos](https://github.com/user-attachments/assets/4a9d79bb-cf0b-42a8-bbd2-df239bfd3a36)

![2 2-vscode-proyecto](https://github.com/user-attachments/assets/911d866c-df60-4864-9b0a-ae5e7ec7670a)

#### Fase 3. Configuración de la conexión TLS

![Screenshot 2026-12-02 095342](https://github.com/user-attachments/assets/25ff8da9-46c2-40ea-8d4a-074d9f4be18e)

![Screenshot 2026-12-02 095342](https://github.com/user-attachments/assets/cfec8def-63be-4778-a35c-4896373e1f53)

![Screenshot 2026-12-02 095342](https://github.com/user-attachments/assets/8bf676ae-d26c-4a93-b07b-baecf101177d)

![Screenshot 2026-12-02 095612](https://github.com/user-attachments/assets/5e9654f5-ab1c-4b0d-9dea-dbe535ccf86b)

![Screenshot 2026-12-02 095735](https://github.com/user-attachments/assets/b636e035-2644-4133-ad5e-d57ebdc10187)

![Screenshot 2026-12-02 095735](https://github.com/user-attachments/assets/b9da4ff7-47a4-45a6-9bb7-abf16ab6cd54)

![Screenshot 2026-12-02 095735](https://github.com/user-attachments/assets/ce9a6026-d00c-476a-95ef-d5140c570498)

![Screenshot 2026-12-02 100136](https://github.com/user-attachments/assets/3863ac83-86b2-4c2c-8a8f-51d46d68c42d)

#### Fase 4. Ejecución y validación desde VS Code

![Screenshot 2026-12-02 111544](https://github.com/user-attachments/assets/f3444b65-41ea-4dea-b24f-e37c7a932233)

![Screenshot 2026-12-02 112819](https://github.com/user-attachments/assets/791a3b76-aca1-4023-9fa5-03b0c5d26fb9)

![Screenshot 2026-12-02 112830](https://github.com/user-attachments/assets/ccd2b3bb-caf3-47fe-a950-40caed91c31c)

![vscode_test](https://github.com/user-attachments/assets/ef6644da-210c-4c80-8d6a-e350586a7cfc)

#### Fase 5. Pruebas con Docker

![term_test](https://github.com/user-attachments/assets/bda7f7bb-776c-459d-81c2-a8587be91200)

![term_test2](https://github.com/user-attachments/assets/b8f2ef06-b105-48ed-b9fe-197f45f0cd72)

![term_test3](https://github.com/user-attachments/assets/d32cb017-5a7b-4bd4-801b-7296cce39261)

## Referencias

- [Crear una instancia Autonomous Database](https://docs.oracle.com/en-us/iaas/autonomous-database-serverless/doc/autonomous-provision.html)
- [Configurar acceso TLS](https://docs.oracle.com/en-us/iaas/autonomous-database-serverless/doc/support-tls-mtls-authentication.html)
- [Conectar Python sin wallet](https://docs.oracle.com/en-us/iaas/autonomous-database-serverless/doc/connecting-python-tls.html)
- [Crear usuarios de base de datos](https://docs.oracle.com/en-us/iaas/autonomous-database-serverless/doc/manage-users-create.html)
- [Habilitar Database Actions para usuarios de base de datos](https://docs.oracle.com/en/cloud/paas/autonomous-database/serverless/adbsb/connect-database-actions.html)
