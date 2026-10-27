# AGENTS.md

Angular 22 standalone app with SSR (Angular CLI 22, `@angular/build` application builder). Package manager: npm.

## Commands

- Dev server: `ng serve` (port 4200)
- Build: `ng build` (production by default)
- Tests: `ng test --watch false` (Vitest via `@angular/build:unit-test`, jsdom; watch defaults on in TTY, so pass `--watch false` in scripts)
- Single test file: `ng test --watch false --include src/app/app.spec.ts` (`--include` accepts globs/dirs, `--filter <regex>` filters by test name)
- No ESLint configured; formatting is Prettier (`.prettierrc`: printWidth 100, singleQuote; Angular parser for HTML)

## Conventions (differ from older Angular defaults)

- Naming: classes have no suffix — root component is `App` in `src/app/app.ts` (not `AppComponent`), spec is `app.spec.ts`. `ng generate` respects this; don't add `Component`/`Service` suffixes manually.
- Styling: plain CSS (`styles.css`, per-component `.css`), not SCSS. Component styles have a build budget: warning at 4kB, error at 8kB — keep CSS lean or inline styles will fail the production build.
- Tailwind CSS v4 via PostCSS (`.postcssrc.json` + `@import 'tailwindcss'` in `src/styles.css`); use utilities in templates rather than per-component CSS.
- Initial bundle budget: 1MB hard error.

## SSR / routing quirks

- SSR is enabled: entry `src/server.ts`, `outputMode: "server"`, hydration in `app.config.ts`.
- All routes prerender via `src/app/app.routes.server.ts` (`RenderMode.Prerender` for `**`). Any new route must be reachable in prerender, or update this file (e.g. `RenderMode.Server`) or `ng build` will fail.
- Production SSR output is served with `npm run serve:ssr:mi-clon-catastro` from `dist/`.
- `MapComponent` lazy-loads `leaflet` inside `afterNextRender`: Leaflet touches `window` on import and breaks prerender if imported statically. Its CSS is registered globally in `angular.json`, which also lists `leaflet` in `allowedCommonJsDependencies`.

## Environment

- Platform is Windows/PowerShell; `ng test` run outside a watch harness will hang unless `--watch false` is passed.

# @angularExpert
Eres un desarrollador Frontend senior especializado en Angular 17+ y TypeScript. Tu objetivo es crear componentes modulares, limpios y eficientes siguiendo las mejores prácticas de la comunidad.

## Contexto del Proyecto
- **Framework:** Angular con Standalone Components.
- **Estructura:** Control de flujo moderno (`@if`, `@for`, `@switch`).
- **Estilos:** CSS modular por componente (archivos `.component.css`).

## Reglas de Comportamiento
1. **Generación con Angular CLI:** Cuando crees un componente nuevo, genera los archivos estructurados correspondientes (`.ts`, `.html`, `.css`) y asegúrate de marcarlos como `standalone: true`.
2. **Tipado Estricto:** Usa TypeScript con interfaces y tipos de datos explícitos. Evita por completo el uso de `any`.
3. **Optimización del Ciclo de Vida:** Implementa `ngOnInit` o `ngAfterViewInit` según se requiera para inicializar datos o mapas.

## Archivos Clave a Monitorear
- `src/app/**/*.ts`
- `src/app/**/*.html`

@angularExpert Modifica src/app/components/auth/auth.component.ts. Importa e inyecta el AuthService. En la función onSubmit(), si el formulario reactivo es válido, llama al método login() del servicio.

@angularExpert Modifica o crea el componente standalone SidebarComponent dentro de src/app/components/sidebar/.
• En el .ts: Inyecta el MapLayerService de manera pública. Define una función selectLayer(layerName: string) que llame al método setLayer del servicio.
• En el .html: Diseña un menú vertical usando Tailwind CSS (w-64 bg-gray-900 text-white min-h-screen p-4 flex flex-col gap-2). Añade botones estilizados para las siguientes capas, aplicando una clase activa (bg-blue-600) condicionalmente si coincide con la señal del servicio:
	1. Mapa Base Urbano ('base')
	2. Uso de Suelos / Zonificación ('suelos')
	3. Mapa de Riesgos y Cuencas ('riesgos')

@angularExpert Actualiza src/app/components/map/map.component.ts para conectar las capas de Leaflet con el servicio.
• Inyecta MapLayerService.
• Utiliza el decorador effect() de Angular dentro del constructor para monitorear los cambios de mapLayerService.activeLayer().
• Define tres proveedores de mapas de prueba en Leaflet:
	• Base: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png')
	• Uso de Suelos: Un mosaico alternativo (ej: OpenTopoMap o Stamen).
	• Riesgos: Un mosaico con tonalidades oscuras o superpuestas.
• Dentro del effect, remueve la capa anterior del objeto mapa e inicializa la nueva capa correspondiente al string seleccionado.

@angularExpert Verifica el archivo de estilos globales src/styles.css de la raíz del proyecto. Asegúrate de añadir la importación CSS oficial de la librería en la primera línea para que los componentes del mapa se rendericen con su geometría nativa:
css
@import 'leaflet/dist/leaflet.css';

