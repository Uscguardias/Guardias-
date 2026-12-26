# Guardias

App web instalable para cuadrantes de guardia. Aquí solo está el código: ni nombres, ni PIN, ni guardias.

- `index.html`, `app.js`, `app.css`, `motor.js`: la app (GitHub Pages).
- `config.js`: dirección del servidor.
- `lib/exceljs.min.js`: generador de Excel (licencia MIT); solo se carga al exportar.
- `sw.js`: permite abrirla sin conexión. Al publicar una versión, cambia el número de `V`.
- `servidor/api`: función de Supabase. `acciones.js` son las reglas, `servicio.js` las une con la base de datos y `motor.js` calcula los turnos (es el mismo que usa la app).
- `servidor/migrations`: base de datos.

## Dos direcciones

- Raíz: la app real. `pruebas/`: la misma app contra el servidor de pruebas, con personas inventadas. La genera `publicar.sh`; no se edita a mano.
- `servidor/arranque.ts`: prepara una base nueva. Los datos nunca pasan por el repositorio.
