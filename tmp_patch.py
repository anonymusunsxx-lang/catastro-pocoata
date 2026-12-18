from pathlib import Path
p = Path('src/app/components/feature-details/feature-details.component.ts')
s = p.read_text(encoding='utf-8')
old = """import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';"""
new = """import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { TramitesPredioComponent } from './tramites-predio.component';"""
assert old in s
s = s.replace(old, new)

old2 = """@Component({
  selector: 'app-feature-details',
  imports: [DecimalPipe],
  templateUrl: './feature-details.component.html',
  styleUrl: './feature-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})"""
new2 = """@Component({
  selector: 'app-feature-details',
  imports: [DecimalPipe, TramitesPredioComponent],
  templateUrl: './feature-details.component.html',
  styleUrl: './feature-details.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})"""
assert old2 in s
s = s.replace(old2, new2)

old3 = """  readonly selected = this.dataService.selectedFeature;

  // Coordenadas WGS84 del predio: se mantienen en memoria para el PDF,"""
new3 = """  readonly selected = this.dataService.selectedFeature;
  readonly pestanaActiva = signal<'ficha' | 'tramites'>('ficha');

  // Coordenadas WGS84 del predio: se mantienen en memoria para el PDF,"""
assert old3 in s
s = s.replace(old3, new3)

old4 = """  cerrar(): void {
    this.dataService.clearSelection();
  }"""
new4 = """  cerrar(): void {
    this.dataService.clearSelection();
  }

  seleccionarPestana(pestana: 'ficha' | 'tramites'): void {
    this.pestanaActiva.set(pestana);
  }"""
assert old4 in s
s = s.replace(old4, new4)

# also reset tab when selection changes? easier: in effect when selected changes
old5 = """      if (selected) {
        // Al cambiar de predio, el acordeón vuelve a su estado por defecto.
        this.seccionesAbiertas.set({ ...SECCIONES_POR_DEFECTO });
        void this.cargarRelacion(selected);
      }"""
new5 = """      if (selected) {
        // Al cambiar de predio, el acordeón vuelve a su estado por defecto.
        this.seccionesAbiertas.set({ ...SECCIONES_POR_DEFECTO });
        this.pestanaActiva.set('ficha');
        void this.cargarRelacion(selected);
      }"""
if old5 in s:
    s = s.replace(old5, new5)
else:
    # try with different encoding for accented char
    old5b = """      if (selected) {
        // Al cambiar de predio, el acorde��n vuelve a su estado por defecto.
        this.seccionesAbiertas.set({ ...SECCIONES_POR_DEFECTO });
        void this.cargarRelacion(selected);
      }"""
    new5b = """      if (selected) {
        // Al cambiar de predio, el acordeón vuelve a su estado por defecto.
        this.seccionesAbiertas.set({ ...SECCIONES_POR_DEFECTO });
        this.pestanaActiva.set('ficha');
        void this.cargarRelacion(selected);
      }"""
    if old5b in s:
        s = s.replace(old5b, new5b)
    else:
        # fallback: replace by regex-like manual
        import re
        pattern = r"(if \(selected\) \{\n\s+// Al cambiar de predio,[^\n]*\n\s+this\.seccionesAbiertas\.set\(\{ \.\.\.SECCIONES_POR_DEFECTO \}\);\n)(\s+void this\.cargarRelacion\(selected\);)"
        m = re.search(pattern, s)
        if not m:
            raise SystemExit('NOT FOUND')
        s = s[:m.start()] + m.group(1) + "        this.pestanaActiva.set('ficha');\n" + m.group(2) + s[m.end():]

p.write_text(s, encoding='utf-8')
print('ok')
