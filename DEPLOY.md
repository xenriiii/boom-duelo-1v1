# Guía de Instalación, Firebase y Despliegue — ¡BOOM! Duelo 1v1

Esta guía explica paso a paso cómo configurar **Firebase Realtime Database**, ejecutar el juego en tu ordenador y desplegarlo gratis en **Vercel** o **Netlify** para obtener un enlace permanente y jugar online con amigos.

---

## 1. Ejecutar en local

### Requisitos previos
- [Node.js](https://nodejs.org/) v18 o superior.

### Pasos
1. Instala las dependencias:
   ```bash
   npm install
   ```
2. Crea tu archivo de variables de entorno copiando `.env.example`:
   ```bash
   cp .env.example .env
   ```
   *(En Windows PowerShell: `Copy-Item .env.example .env`)*
3. Rellena las 7 variables `VITE_FIREBASE_*` dentro de `.env` siguiendo la **Sección 2**.
4. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```
5. Abre la URL que aparece en consola (por defecto `http://localhost:5173`).
   > Para probar el 1v1 tú solo en local, abre una ventana normal y otra de incógnito (o dos navegadores distintos).

---

## 2. Configurar Firebase Realtime Database (Gratis)

El multijugador en tiempo real utiliza **Firebase Realtime Database** (plan Spark gratuito, no requiere tarjeta de crédito).

### Paso 1: Crear el proyecto
1. Entra en la [Consola de Firebase](https://console.firebase.google.com/).
2. Haz clic en **Agregar proyecto** y ponle un nombre (por ejemplo, `boom-duelo-1v1`).
3. Puedes desactivar Google Analytics si no lo necesitas y pulsa **Crear proyecto**.

### Paso 2: Activar Realtime Database
1. En el menú lateral izquierdo, ve a **Compilación (Build) → Realtime Database**.
2. Pulsa **Crear base de datos**.
3. Elige la ubicación más cercana (por ejemplo, `europe-west1` para Europa o `us-central1` para América).
4. Selecciona **Comenzar en modo de prueba** y pulsa **Habilitar**.

### Paso 3: Aplicar las reglas de seguridad
1. Dentro de **Realtime Database**, entra en la pestaña **Reglas (Rules)**.
2. Copia el contenido completo del archivo `firebase.database.rules.json` de este proyecto y pégalo en el editor de Firebase.
3. Pulsa **Publicar**.

### Paso 4: Obtener las 7 credenciales `VITE_FIREBASE_*`
1. En la consola de Firebase, pulsa el icono de engranaje junto a **Descripción general del proyecto → Configuración del proyecto**.
2. Baja hasta la sección **Tus apps** y haz clic en el icono **Web (`</>`)**.
3. Registra la app con un apodo (ej. `boom-web`) y pulsa **Registrar app**.
4. Firebase te mostrará un bloque `firebaseConfig`. Copia los valores en tu archivo `.env`:

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_DATABASE_URL=https://tu-proyecto-default-rtdb.europe-west1.firebasedatabase.app
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

> **Importante:** Asegúrate de que `VITE_FIREBASE_DATABASE_URL` esté incluida. Si no aparece en `firebaseConfig`, cópiala directamente de la barra superior dentro de **Realtime Database → Datos**.

---

## 3. Desplegar gratis para tener un enlace permanente

Sube primero tu proyecto a un repositorio de **GitHub** (el archivo `.gitignore` ya evita subir tu `.env` privado).

### Opción A: Desplegar en Vercel (Recomendado)
1. Entra en [vercel.com](https://vercel.com/) e inicia sesión con GitHub.
2. Pulsa **Add New… → Project** y selecciona tu repositorio `boom-duelo-1v1`.
3. Vercel detectará automáticamente **Vite**:
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Despliega la sección **Environment Variables** y añade las **7 variables** `VITE_FIREBASE_*` con sus valores reales.
5. Pulsa **Deploy**.
6. En menos de un minuto tendrás tu enlace permanente (ej. `https://boom-duelo-1v1.vercel.app`).

### Opción B: Desplegar en Netlify
1. Entra en [app.netlify.com](https://app.netlify.com/) e inicia sesión con GitHub.
2. Pulsa **Add new site → Import an existing project** y elige tu repositorio.
3. Verifica la configuración de compilación:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
4. Pulsa **Add environment variables** y añade las **7 variables** `VITE_FIREBASE_*`.
5. Pulsa **Deploy site**.
6. Netlify generará tu enlace público permanente, que además puedes personalizar en **Site configuration → Change site name**.

---

## 4. Verificación rápida post-despliegue

1. Abre tu enlace desplegado y crea una sala.
2. Pulsa **Copiar enlace** y envíaselo a tu rival (o ábrelo en tu móvil con datos).
3. Al abrir `?sala=CODIGO`, el código se rellenará automáticamente en el Lobby.
4. Si uno de los dos recarga la página en mitad de la partida, el juego reconectará automáticamente a la sala activa.
