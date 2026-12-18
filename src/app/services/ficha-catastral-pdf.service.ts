import { Injectable } from '@angular/core';
import { featureCenter } from '../data/catastro-geometry';
import type { Ambiente, CatastroFeature, Propietario, Vivienda } from '../data/catastro.types';

export interface FichaCatastralPdfInput {
  readonly vivienda: Vivienda;
  readonly propietario: Propietario | null;
  readonly ambientes: readonly Ambiente[];
  readonly feature: CatastroFeature;
  readonly centroWgs84?: readonly [number, number] | null;
  readonly fechaEmision?: Date;
}

type Punto = readonly [number, number];

function texto(value: string | null | undefined): string {
  const limpio = (value ?? '').trim();
  return limpio.length > 0 ? limpio : '-';
}

function numero(value: number | null | undefined, fractionDigits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '-';
  }
  return value.toLocaleString('es-BO', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

function formatoFecha(fecha: Date): string {
  const dia = String(fecha.getDate()).padStart(2, '0');
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  return `${dia}/${mes}/${fecha.getFullYear()}`;
}

function numeroCertificado(vivienda: Vivienda, fechaEmision: Date): string {
  const guardado = vivienda.numero_certificado?.trim();
  if (guardado) {
    return guardado;
  }
  const base = vivienda.id_vivienda > 0 ? vivienda.id_vivienda : 1;
  return `NÂº ${String(base).padStart(4, '0')}/${fechaEmision.getFullYear()}`;
}

function obtenerAnilloExterior(feature: CatastroFeature): readonly Punto[] | null {
  const geom = feature.geometry;
  if (!geom || !geom.coordinates) {
    return null;
  }

  let bruto: unknown = null;
  if (geom.type === 'Polygon') {
    bruto = (geom.coordinates as unknown as number[][][])[0];
  } else if (geom.type === 'MultiPolygon') {
    bruto = (geom.coordinates as unknown as number[][][][])[0]?.[0];
  } else if (geom.type === 'LineString') {
    const linea = geom.coordinates as unknown as number[][];
    if (Array.isArray(linea) && linea.length >= 4) {
      bruto = linea;
    }
  }

  if (!Array.isArray(bruto)) {
    return null;
  }

  const puntos: Punto[] = [];
  for (const punto of bruto as unknown[]) {
    if (
      Array.isArray(punto) &&
      typeof punto[0] === 'number' &&
      typeof punto[1] === 'number' &&
      Number.isFinite(punto[0]) &&
      Number.isFinite(punto[1])
    ) {
      puntos.push([punto[0], punto[1]]);
    }
  }
  return puntos.length >= 3 ? puntos : null;
}

@Injectable({
  providedIn: 'root',
})
export class FichaCatastralPdfService {
  async generar(input: FichaCatastralPdfInput): Promise<void> {
    const [{ jsPDF }, autotableModule, qrcodeModule] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
      import('qrcode'),
    ]);
    const autoTable = autotableModule.default;
    const QRCode = qrcodeModule as unknown as {
      toDataURL: (text: string, options?: { width?: number; margin?: number }) => Promise<string>;
      default?: { toDataURL: (text: string, options?: { width?: number; margin?: number }) => Promise<string> };
    };
    const toDataURL = QRCode.toDataURL?.bind(QRCode) ?? QRCode.default?.toDataURL?.bind(QRCode.default);
    const doc = new jsPDF({ unit: 'mm' });

    const { vivienda, propietario, ambientes, feature } = input;
    const fechaEmision = input.fechaEmision ?? new Date();
    const centro = input.centroWgs84 ?? featureCenter(feature);
    const certificado = numeroCertificado(vivienda, fechaEmision);

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margen = 14;
    const anchoUtil = pageWidth - margen * 2;
    let y = margen;

    const ensureSpace = (altoNecesario: number): void => {
      if (y + altoNecesario > pageHeight - margen) {
        doc.addPage();
        y = margen;
      }
    };

    const drawTable = (
      head: (string | number)[][],
      body: (string | number)[][],
      startY: number,
    ): number => {
      autoTable(doc, {
        head,
        body,
        startY,
        margin: { top: margen, left: margen, right: margen, bottom: margen },
        styles: { fontSize: 9, cellPadding: 2 },
        headStyles: { fontSize: 9 },
      });
      const last = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
      return last?.finalY ?? startY + 10;
    };

    const tituloSeccion = (titulo: string): void => {
      ensureSpace(24);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(titulo, margen, y);
    };

    // ---- QR de verificaciÃ³n (esquina superior derecha) ----
    const codigoParaQr = certificado.trim();
    const baseUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost:4200';
    const urlVerificacion = `${baseUrl}/verificar/${encodeURIComponent(codigoParaQr)}`;
    try {
      if (!toDataURL) { throw new Error('QR no disponible'); } const qrDataUrl = await toDataURL(urlVerificacion, { width: 180, margin: 1 });
      const qrSize = 24;
      const qrX = pageWidth - margen - qrSize;
      const qrY = margen - 2;
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(71, 85, 105);
      doc.text('Verificar autenticidad', qrX + qrSize / 2, qrY + qrSize + 3, {
        align: 'center',
      });
    } catch {
      // Si el QR falla, el PDF se genera igual sin bloquear al usuario.
    }

    // ---- Encabezado institucional ----
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(14);
    doc.text('GOBIERNO AUTÃ“NOMO MUNICIPAL DE POCOATA', pageWidth / 2, y + 4, {
      align: 'center',
    });
    doc.setFontSize(12);
    doc.text('CERTIFICADO DE REGISTRO Y AVALÃšO CATASTRAL', pageWidth / 2, y + 11, {
      align: 'center',
    });

    y += 16;
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.6);
    doc.line(margen, y, pageWidth - margen, y);

    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    doc.text(`NÃºmero de Certificado: ${certificado}`, margen, y);
    doc.text(`Fecha de emisiÃ³n: ${formatoFecha(fechaEmision)}`, pageWidth - margen, y, {
      align: 'right',
    });
    y += 5;
    doc.text(`CÃ³digo Catastral: ${texto(vivienda.codigo_catastral)}`, margen, y);
    const handle =
      feature.properties['EntityHandle'] ?? feature.properties['_id'] ?? '-';
    doc.text(`EntityHandle: ${handle}`, pageWidth - margen, y, { align: 'right' });

    y += 6;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margen, y, pageWidth - margen, y);
    y += 8;

    // ---- 1. Datos Legales y del Propietario ----
    tituloSeccion('1. Datos Legales y del Propietario');
    y = drawTable(
      [['Dato', 'Valor']],
      [
        ['Nombre completo', texto(propietario?.nombre_completo)],
        ['Documento de Identidad', texto(propietario?.documento_identidad)],
        ['TelÃ©fono', texto(propietario?.telefono)],
        ['Correo electrÃ³nico', texto(propietario?.email)],
        ['NÂº MatrÃ­cula de Propiedad / DD.RR.', texto(vivienda.matricula_propiedad)],
        ['NÂº de Testimonio', texto(vivienda.numero_testimonio)],
      ],
      y + 6,
    );
    y += 6;

    const totalM2Construidos = ambientes
      .filter((ambiente) => ambiente.es_construido)
      .reduce((sum, ambiente) => sum + ambiente.metros_cuadrados, 0);
    const totalTerreno = vivienda.metros_terreno * vivienda.valor_m2_terreno;
    const avaluoTotal = totalTerreno + totalM2Construidos * vivienda.valor_m2_construido;

    // ---- 2. Datos TÃ©cnicos, Superficies y Uso de Suelo ----
    tituloSeccion('2. Datos TÃ©cnicos, Superficies y Uso de Suelo');
    y = drawTable(
      [['Dato', 'Valor']],
      [
        ['DirecciÃ³n', texto(vivienda.direccion)],
        ['Tipo de propiedad', texto(vivienda.tipo_propiedad)],
        ['Uso de suelo / PatrÃ³n de asentamiento', texto(vivienda.patron_asentamiento)],
        [
          'Coordenadas georreferenciadas (WGS84)',
          centro ? `${centro[0].toFixed(7)}, ${centro[1].toFixed(7)}` : '-',
        ],
        [
          'Superficie segÃºn Testimonio (mÂ²)',
          vivienda.superficie_testimonio === null ? '-' : `${numero(vivienda.superficie_testimonio)} mÂ²`,
        ],
        ['Superficie de Terreno segÃºn Relevamiento (mÂ²)', `${numero(vivienda.metros_terreno)} mÂ²`],
        ['Superficie Construida (mÂ²)', `${numero(totalM2Construidos)} mÂ²`],
      ],
      y + 6,
    );
    y += 6;

    // ---- 3. Deslindes y Colindancias ----
    tituloSeccion('3. Deslindes y Colindancias');
    y = drawTable(
      [['Punto cardinal', 'Colindancia']],
      [
        ['Norte', texto(vivienda.colindancia_norte)],
        ['Sur', texto(vivienda.colindancia_sur)],
        ['Este', texto(vivienda.colindancia_este)],
        ['Oeste', texto(vivienda.colindancia_oeste)],
      ],
      y + 6,
    );
    y += 6;

    // ---- 4. AvalÃºo Catastral y Ambientes ----
    tituloSeccion('4. AvalÃºo Catastral y Ambientes');
    const construidos = ambientes.filter((ambiente) => ambiente.es_construido);
    const ambienteBody: (string | number)[][] =
      construidos.length > 0
        ? construidos.map((ambiente) => [
            ambiente.nombre_ambiente,
            String(ambiente.nivel_piso),
            `${ambiente.largo} Ã— ${ambiente.ancho}`,
            numero(ambiente.metros_cuadrados),
          ])
        : [['Sin ambientes construidos registrados', '-', '-', '-']];
    y = drawTable(
      [['Ambiente', 'Nivel piso', 'Dimensiones (m)', 'Superficie (mÂ²)']],
      ambienteBody,
      y + 6,
    );
    y += 6;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Resumen de valores', margen, y);
    y = drawTable(
      [['Concepto', 'Valor']],
      [
        ['Valor mÂ² terreno (Bs.)', numero(vivienda.valor_m2_terreno)],
        ['Valor mÂ² construido (Bs.)', numero(vivienda.valor_m2_construido)],
        ['Superficie construida (mÂ²)', numero(totalM2Construidos)],
        ['Valor total del terreno (Bs.)', numero(totalTerreno)],
        ['AvalÃºo Total Estimado (Bs.)', numero(avaluoTotal)],
      ],
      y + 6,
    );
    y += 8;

    // ---- 5. GraficaciÃ³n del Predio y Norte MagnÃ©tico ----
    const cajaAlto = 82;
    ensureSpace(cajaAlto + 22);
    tituloSeccion('5. GraficaciÃ³n del Predio y Norte MagnÃ©tico');
    const cajaY = y + 6;
    const cajaX = margen;
    const cajaAncho = anchoUtil;
    const cajaAbajo = cajaY + cajaAlto;

    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.5);
    doc.setFillColor(241, 245, 249);
    doc.rect(cajaX, cajaY, cajaAncho, cajaAlto, 'FD');

    const norteX = cajaX + cajaAncho - 12;
    const norteTop = cajaY + 8;
    const norteBase = cajaY + 19;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(37, 99, 235);
    doc.text('N', norteX, norteTop - 2, { align: 'center' });
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.6);
    doc.line(norteX, norteBase, norteX, norteTop + 3);
    doc.setFillColor(37, 99, 235);
    doc.triangle(norteX - 2.2, norteTop + 3, norteX + 2.2, norteTop + 3, norteX, norteTop, 'F');

    const ring = obtenerAnilloExterior(feature);
    if (ring && ring.length >= 3) {
      const latPromedio = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
      const cosLat = Math.cos((latPromedio * Math.PI) / 180);
      const xs = ring.map((p) => p[0] * cosLat);
      const ys = ring.map((p) => p[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const spanX = maxX - minX;
      const spanY = maxY - minY;
      const dispAncho = cajaAncho - 16;
      const dispAlto = cajaAlto - 24;
      const escala = spanX > 0 && spanY > 0 ? Math.min(dispAncho / spanX, dispAlto / spanY) : 0;
      const anchoDibujo = spanX * escala;
      const altoDibujo = spanY * escala;
      const origenX = cajaX + (cajaAncho - anchoDibujo) / 2;
      const origenY = cajaY + 4 + (dispAlto - altoDibujo) / 2;

      const aPdf = (i: number): Punto => [
        origenX + (xs[i] - minX) * escala,
        origenY + (maxY - ys[i]) * escala,
      ];

      doc.setDrawColor(37, 99, 235);
      doc.setLineWidth(0.7);
      let anterior = aPdf(0);
      for (let i = 1; i < ring.length; i++) {
        const actual = aPdf(i);
        doc.line(anterior[0], anterior[1], actual[0], actual[1]);
        anterior = actual;
      }
      const primero = aPdf(0);
      if (Math.abs(anterior[0] - primero[0]) > 0.001 || Math.abs(anterior[1] - primero[1]) > 0.001) {
        doc.line(anterior[0], anterior[1], primero[0], primero[1]);
      }
      doc.setFillColor(37, 99, 235);
      for (let i = 0; i < ring.length; i++) {
        const p = aPdf(i);
        doc.circle(p[0], p[1], 0.55, 'F');
      }

      const metrosPorGradoLat = 111320;
      const spanXMetros = spanX * metrosPorGradoLat;
      const spanYMetros = spanY * metrosPorGradoLat;
      const metrosPorMm = anchoDibujo > 0 ? spanXMetros / anchoDibujo : altoDibujo > 0 ? spanYMetros / altoDibujo : 0;
      if (metrosPorMm > 0) {
        const candidatos = [1, 2, 5, 10, 20, 50, 100, 200, 500];
        let tramoMetros = candidatos[0];
        for (const candidato of candidatos) {
          if (candidato / metrosPorMm <= 30) {
            tramoMetros = candidato;
          } else {
            break;
          }
        }
        const tramoMm = tramoMetros / metrosPorMm;
        const escalaX = cajaX + 8;
        const escalaY = cajaAbajo - 9;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(51, 65, 85);
        doc.text('Escala grÃ¡fica aprox.', escalaX, escalaY - 2.5);
        doc.setFillColor(15, 23, 42);
        doc.setDrawColor(15, 23, 42);
        doc.rect(escalaX, escalaY, tramoMm / 2, 1.4, 'F');
        doc.rect(escalaX + tramoMm / 2, escalaY, tramoMm / 2, 1.4, 'S');
        doc.text('0', escalaX, escalaY + 4.5);
        doc.text(`${tramoMetros / 2} m`, escalaX + tramoMm / 2, escalaY + 4.5, { align: 'center' });
        doc.text(`${tramoMetros} m`, escalaX + tramoMm, escalaY + 4.5, { align: 'right' });
      }
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('Sin geometrÃ­a poligonal disponible para graficar', cajaX + cajaAncho / 2, cajaY + cajaAlto / 2, { align: 'center' });
    }

    y = cajaAbajo + 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    const caption = centro
      ? `Predio seleccionado Â· Centro WGS84: ${centro[0].toFixed(7)}, ${centro[1].toFixed(7)}`
      : 'Predio seleccionado';
    doc.text(caption, margen, y);
    y += 10;

    // ---- 6. Pie de Firma ----
    ensureSpace(36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const centroX = pageWidth / 2;
    const lineaFirmaY = y + 16;
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.4);
    doc.line(centroX - 35, lineaFirmaY, centroX + 35, lineaFirmaY);
    doc.text('Firma y Sello', centroX, lineaFirmaY + 6, { align: 'center' });
    doc.setFontSize(9);
    doc.text('Responsable de EmisiÃ³n del Certificado', centroX, lineaFirmaY + 11, { align: 'center' });
    doc.text('Gobierno AutÃ³nomo Municipal de Pocoata', centroX, lineaFirmaY + 16, { align: 'center' });

    const nombreArchivo = `Certificado-Catastral-${certificado.replace(/[^A-Za-z0-9_-]+/g, '-')}.pdf`;
    doc.save(nombreArchivo);
  }
}
