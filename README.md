# Entrenapp · Ritmo 21
PWA de entrenamiento con almacenamiento local. No subir respaldos personales a GitHub.

## Publicación
Settings → Pages → Deploy from a branch → main → /(root) → Save. En iPhone abrir la URL con Safari y elegir Compartir → Añadir a pantalla de inicio.

## Firebase (opcional)
Crear un proyecto independiente Spark, registrar app web, habilitar Authentication con email/contraseña y Firestore en modo producción. Publicar firestore.rules en ese proyecto y configurar firebase-config.js con el objeto web (no claves privadas). El respaldo es manual y reemplaza el anterior; probar aislamiento de cuentas antes de utilizar datos reales.

## Límites
GPS, audio y cronómetro pueden suspenderse al bloquear iOS. Apple Watch se registra manualmente. La pauta no aumenta carga automáticamente ni sustituye indicaciones clínicas. Exportar respaldo local antes de borrar Safari.