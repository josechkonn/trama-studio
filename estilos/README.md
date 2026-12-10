# Style packages

Versioned sources of user style packages. They are not bundled with the app.

TRAMA Studio loads them from `<workspace>/estilos-usuario/<id>/` (the workspace root is set in
`~/Library/Preferences/com.trama.studio.almacenamiento.json`). To install a change:

```bash
rsync -a --delete --exclude .atl --exclude .claude estilos/cine-director/ "<workspace>/estilos-usuario/cine-director/"
```
