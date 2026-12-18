from pathlib import Path
p = Path('src/app/components/feature-details/feature-details.component.html')
s = p.read_text(encoding='utf-8')

old_header = """  <header class="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
    <h3 class="text-sm font-semibold text-gray-800">Ficha Catastral</h3>
    @if (selected()) {
      <button
        type="button"
        (click)="cerrar()"
        class="rounded-lg px-2 py-1 text-lg leading-none text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        aria-label="Cerrar detalle"
      >
        �-
      </button>
    }
  </header>"""

# find close variant
if old_header not in s:
    # try to locate by markers
    start = s.find('<header')
    end = s.find('</header>') + len('</header>')
    old_header = s[start:end]

new_header = """  <header class="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
    <h3 class="text-sm font-semibold text-gray-800">Detalle del Predio</h3>
    @if (selected()) {
      <button
        type="button"
        (click)="cerrar()"
        class="rounded-lg px-2 py-1 text-lg leading-none text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
        aria-label="Cerrar detalle"
      >
        ×
      </button>
    }
  </header>

  @if (selected()) {
    <div class="flex border-b border-gray-200 bg-white px-3 pt-2">
      <button
        type="button"
        (click)="seleccionarPestana('ficha')"
        class="-mb-px rounded-t-lg px-3 py-2 text-xs font-medium transition-colors"
        [class.border-b-2]="pestanaActiva() === 'ficha'"
        [class.border-blue-600]="pestanaActiva() === 'ficha'"
        [class.text-blue-700]="pestanaActiva() === 'ficha'"
        [class.text-gray-500]="pestanaActiva() !== 'ficha'"
      >
        Ficha Catastral
      </button>
      <button
        type="button"
        (click)="seleccionarPestana('tramites')"
        class="-mb-px rounded-t-lg px-3 py-2 text-xs font-medium transition-colors"
        [class.border-b-2]="pestanaActiva() === 'tramites'"
        [class.border-blue-600]="pestanaActiva() === 'tramites'"
        [class.text-blue-700]="pestanaActiva() === 'tramites'"
        [class.text-gray-500]="pestanaActiva() !== 'tramites'"
      >
        Trámites del Predio
      </button>
    </div>
  }"""
s = s.replace(old_header, new_header)

# Wrap content: after <div class="min-h-0 flex-1 overflow-y-auto p-4"> and @if (selected()) { show based on tab
old_content_start = """  <div class="min-h-0 flex-1 overflow-y-auto p-4">
    @if (selected()) {"""
new_content_start = """  <div class="min-h-0 flex-1 overflow-y-auto p-4">
    @if (selected()) {
      @if (pestanaActiva() === 'tramites') {
        <app-tramites-predio [elementoId]="elementoId()" />
      } @else {"""
if old_content_start not in s:
    raise SystemExit('content start not found')
s = s.replace(old_content_start, new_content_start)

# Need to close the extra @else { before the } @else { of no selection / or before footer
# Find the "Ninguna entidad seleccionada" else block
old_no_sel = """    } @else {
      <div class="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">"""
new_no_sel = """      }
    } @else {
      <div class="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">"""
if old_no_sel not in s:
    raise SystemExit('no sel not found')
s = s.replace(old_no_sel, new_no_sel)

# Footer should only show on ficha tab
old_footer = """  <!-- Barra de acciones fija: avalǧo en vivo + botones siempre visibles. -->
  @if (selected()) {"""
# There may be encoding issues; locate by comment marker
idx = s.find('<!-- Barra de acciones fija')
if idx == -1:
    idx = s.find('<footer')
    # find the @if before footer
    # search backwards
    pre = s.rfind('@if (selected()) {', 0, s.find('<footer'))
    if pre == -1:
        raise SystemExit('footer not found')
    old_footer_actual = s[pre:s.find('</aside>')]
else:
    old_footer_actual = s[idx:s.find('</aside>')]

# replace from footer marker to end of aside
footer_start = s.find('  <!-- Barra de acciones fija')
if footer_start == -1:
    footer_start = s.find('  @if (selected()) {\n    <footer')
new_footer = """  <!-- Barra de acciones fija: avalúo en vivo + botones siempre visibles. -->
  @if (selected() && pestanaActiva() === 'ficha') {
    <footer class="sticky bottom-0 border-t border-gray-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(15,23,42,0.06)]">
      <p class="mb-2 flex items-baseline justify-between text-xs text-gray-600">
        <span>Avalúo Total Estimado</span>
        <strong class="text-sm text-blue-800">
          {{ resumenVivienda().avaluoTotal | number: '1.2-2' }} Bs.
        </strong>
      </p>
      <div class="flex gap-2">
        <button
          type="button"
          class="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          [disabled]="loadingRelacion()"
          (click)="guardarFicha()"
        >
          Guardar Ficha
        </button>
        <button
          type="button"
          class="flex-1 rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          [disabled]="loadingRelacion() || !relacion()"
          (click)="descargarFichaPdf()"
        >
          Descargar Certificado PDF
        </button>
      </div>
    </footer>
  }
</aside>
"""
s = s[:footer_start] + new_footer
p.write_text(s, encoding='utf-8')
print('ok')
