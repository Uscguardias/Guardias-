#!/bin/bash
# Copia la app a pruebas/, con el servidor de pruebas. Se ejecuta antes de publicar.
set -e; cd "$(dirname "$0")"; rm -rf pruebas; mkdir pruebas; cp -r app.js app.css motor.js sw.js index.html config.js manifest.webmanifest icons lib pruebas/
sed -i 's/mhphbxwsytmuzgzhmisd/oazbpilfiggpjhnioifc/' pruebas/index.html pruebas/config.js; sed -i 's/pruebas:false/pruebas:true/' pruebas/config.js; sed -i 's/<title>Guardias/<title>Guardias pruebas/;s/content="Guardias"/content="Guardias pruebas"/' pruebas/index.html; sed -i 's/"name":"Guardias","short_name":"Guardias"/"name":"Guardias pruebas","short_name":"G. pruebas"/' pruebas/manifest.webmanifest
