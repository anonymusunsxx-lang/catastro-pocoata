import { Injectable } from '@angular/core';
import type { TipoTramite, TramitePredio } from '../data/catastro.types';

export interface ComprobanteTramitePdfInput {
  readonly tramite: TramitePredio;
  /** Si no se envía, se usa la relación `tipos_tramite` del trámite. */
  readonly tipo?: TipoTramite | null;
}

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

function fechaHora(value: string | null | undefined): string {
  if (!value) {
    return '-';
  }
  const fecha = new Date(value);
  if (Number.isNaN(fecha.getTime())) {
    return value;
  }
  const dia = String(fecha.getDate()).padStart(2, '0');
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const anio = fecha.getFullYear();
  const hora = String(fecha.getHours()).padStart(2, '0');
  const minutos = String(fecha.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${anio} ${hora}:${minutos}`;
}

@Injectable({
  providedIn: 'root',
})
export class ComprobanteTramitePdfService {
  async generar(input: ComprobanteTramitePdfInput): Promise<void> {
    const [{ jsPDF }, qrcodeModule] = await Promise.all([import('jspdf'), import('qrcode')]);

    const QRCode = qrcodeModule as unknown as {
      toDataURL: (text: string, options?: { width?: number; margin?: number }) => Promise<string>;
      default?: {
        toDataURL: (text: string, options?: { width?: number; margin?: number }) => Promise<string>;
      };
    };
    const toDataURL =
      QRCode.toDataURL?.bind(QRCode) ?? QRCode.default?.toDataURL?.bind(QRCode.default);

    // Ticket térmico vertical compacto.
    const doc = new jsPDF({ unit: 'mm', format: [80, 165] });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margen = 5;
    const anchoUtil = pageWidth - margen * 2;
    const centro = pageWidth / 2;

    const { tramite } = input;
    const tipo = input.tipo ?? tramite.tipos_tramite ?? null;
    const codigo = texto(tramite.codigo_seguimiento);

    let y = margen + 1;

    // ---- Encabezado institucional ----
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    const titulo = doc.splitTextToSize('GOBIERNO AUTÓNOMO MUNICIPAL DE POCOATA', anchoUtil);
    doc.text(titulo, centro, y, { align: 'center' });
    y += titulo.length * 3.6 + 0.8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text('COMPROBANTE DE INGRESO DE TRÁMITE', centro, y, { align: 'center' });
    y += 2.5;

    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.5);
    doc.line(margen, y, pageWidth - margen, y);
    y += 3;

    // ---- Código de seguimiento destacado ----
    const altoCodigo = 18;
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(37, 99, 235);
    doc.setLineWidth(0.4);
    doc.roundedRect(margen, y, anchoUtil, altoCodigo, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('CÓDIGO DE SEGUIMIENTO', centro, y + 5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(30, 64, 175);
    doc.text(codigo, centro, y + 13, { align: 'center' });
    y += altoCodigo + 3;

    // ---- Datos del expediente ----
    const dibujarDato = (etiqueta: string, valor: string): void => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(etiqueta.toUpperCase(), margen + 1, y);
      y += 2.8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      const lineas = doc.splitTextToSize(valor, anchoUtil - 2);
      doc.text(lineas, margen + 1, y);
      y += lineas.length * 3.2 + 1.2;
    };

    dibujarDato('Trámite solicitado', texto(tipo?.nombre ?? `Trámite # ${tramite.tipo_tramite_id}`));
    dibujarDato('Fecha/Hora de ingreso', fechaHora(tramite.fecha_ingreso));
    dibujarDato('Solicitante', texto(tramite.solicitante_nombre));
    dibujarDato('C.I.', texto(tramite.solicitante_ci));
    dibujarDato('Arancel (Bs.)', numero(tipo?.arancel_bs));
    dibujarDato(
      'Plazo estimado (días hábiles)',
      tipo?.plazo_dias ? String(tipo.plazo_dias) : '-',
    );
    dibujarDato('Técnico receptor', texto(tramite.tecnico_asignado));

    // ---- QR hacia el portal público ----
    const baseUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost:4200';
    const urlPortal = `${baseUrl}/portal?codigo=${encodeURIComponent(codigo)}`;

    const qrSize = 32;
    const espacioQr = qrSize + 10;
    if (y + espacioQr < pageHeight - 14) {
      try {
        if (!toDataURL) {
          throw new Error('QR no disponible');
        }
        const qrDataUrl = await toDataURL(urlPortal, { width: 300, margin: 1 });
        doc.addImage(qrDataUrl, 'PNG', centro - qrSize / 2, y, qrSize, qrSize);
        y += qrSize + 1;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(71, 85, 105);
        const leyenda = doc.splitTextToSize(
          'Escanee este código QR para consultar el avance de su trámite en línea',
          anchoUtil,
        );
        doc.text(leyenda, centro, y, { align: 'center' });
        y += leyenda.length * 2.6;
      } catch {
        // El PDF se entrega igualmente si la generación del QR falla.
      }
    }

    // ---- Firma / sello de ventanilla ----
    const yFirma = Math.min(Math.max(y + 3, pageHeight - 16), pageHeight - 10);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(margen, yFirma, pageWidth - margen, yFirma);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    doc.text('Firma y sello de ventanilla', centro, yFirma + 3.5, { align: 'center' });

    const nombreArchivo = `Comprobante_${codigo.replace(/[^A-Za-z0-9-]/g, '_')}.pdf`;
    doc.save(nombreArchivo);
  }
}
