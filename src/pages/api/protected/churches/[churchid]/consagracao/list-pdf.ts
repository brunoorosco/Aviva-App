// pages/api/protected/churches/[churchid]/consagracao/list-pdf.ts
import type { NextApiRequest, NextApiResponse } from "next";
import path from "path";
import fs from "fs";
import { ministerialLevels, TMinisterialLevel } from "@/domain/models/ministerial";
import { capitalizeWords } from "@/utils/capitalizaFirst";

export interface Consagrado {
  id: string;
  name: string;
  rede?: { _id: string; name: string } | string;
  role?: TMinisterialLevel | string;
  nextRole?: TMinisterialLevel | string;
}

export interface PdfEntry {
  name: string;
  rede: string;
  role: string;
  nextRole: string;
}

export type PdfSortOrder = "alfabetica" | "celula" | "cargo" | "cargo-inverso-rede";

const getRedeName = (rede?: { _id: string; name: string } | string): string => {
  if (!rede) return "Sem Rede";
  return typeof rede === "string" ? rede : rede.name || "Sem Rede";
};

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function capitalizar(words: string): string {
  return words
    .split(" ")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function levelLabel(level: string): string {
  return level
    .replace(/_/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

type Section = {
  title: string;
  level?: string;
  entries: PdfEntry[];
};

/** Agrupa/ordena a lista de consagrados conforme o modo escolhido. */
export function groupConsagrados(
  users: Record<string, Consagrado[]> | undefined,
  sortOrder: PdfSortOrder
): Section[] {
  // Plano A: recebido já organizado (objeto {level: []} e/ou arrays nomeados por rede)
  if (users && typeof users === "object" && !Array.isArray(users)) {
    const sections: Section[] = [];
    for (const [key, value] of Object.entries(users)) {
      if (key === "date" || key === "concluedAt") continue;
      if (Array.isArray(value) && value.length > 0) {
        sections.push({
          title: levelLabel(key),
          level: key,
          entries: value.map((u) => ({
            name: u.name || "-",
            rede: getRedeName(u.rede),
            role: u.role ? levelLabel(u.role) : "-",
            nextRole: u.nextRole ? levelLabel(u.nextRole) : "-",
          })),
        });
      }
    }
    if (sections.length > 0) return sections;
  }

  // Plano B: recebido como array simples
  if (Array.isArray(users) && users.length > 0) {
    const list: Consagrado[] = users;
    if (sortOrder === "alfabetica") {
      const flat = [...list]
        .filter((u) => u.name)
        .sort((a, b) =>
          (a.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").localeCompare(
            (b.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
            "pt-BR",
            { sensitivity: "base" }
          )
        )
        .map((u) => ({
          name: u.name,
          rede: getRedeName(u.rede),
          role: u.role ? levelLabel(u.role) : "-",
          nextRole: u.nextRole ? levelLabel(u.nextRole) : "-",
        }));
      return [{ title: "Todos os Consagrados", entries: flat }];
    }

    if (sortOrder === "celula") {
      const groups: Record<string, Consagrado[]> = {};
      for (const u of list) {
        const r = getRedeName(u.rede);
        if (!groups[r]) groups[r] = [];
        groups[r].push(u);
      }
      return Object.entries(groups)
        .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
        .map(([r, arr]) => ({
          title: r === "Sem Rede" ? r : `Rede: ${r}`,
          entries: arr
            .sort((x, y) => (x.name || "").localeCompare(y.name || "", "pt-BR"))
            .map((u) => ({
              name: u.name || "-",
              rede: getRedeName(u.rede),
              role: u.role ? levelLabel(u.role) : "-",
              nextRole: u.nextRole ? levelLabel(u.nextRole) : "-",
            })),
        }));
    }

    // separadoPorCargo (Padrão do tab)
    const byCargo: Record<string, Consagrado[]> = {};
    for (const u of list) {
      const cargo = u.nextRole || u.role || "Não informado";
      if (!byCargo[cargo]) byCargo[cargo] = [];
      byCargo[cargo].push(u);
    }
    const orderedLevels = Object.keys(byCargo).sort((a, b) => {
      const ia = ministerialLevels.indexOf(a as TMinisterialLevel);
      const ib = ministerialLevels.indexOf(b as TMinisterialLevel);
      const va = ia === -1 ? 999 : ia;
      const vb = ib === -1 ? 999 : ib;
      if (va !== vb) return va - vb;
      return a.localeCompare(b, "pt-BR");
    });
    return orderedLevels.map((c) => ({
      title: `Cargo: ${levelLabel(c)}`,
      entries: byCargo[c]
        .sort((x, y) => (x.name || "").localeCompare(y.name || "", "pt-BR"))
        .map((u) => ({
          name: u.name || "-",
          rede: getRedeName(u.rede),
          role: u.role ? levelLabel(u.role) : "-",
          nextRole: u.nextRole ? levelLabel(u.nextRole) : "-",
        })),
    }));
  }

  return [];
}

function logoToBase64(): string {
  const logoPath = path.join(process.cwd(), "public", "logo-preto.png");
  if (!fs.existsSync(logoPath)) return "";
  const buffer = fs.readFileSync(logoPath);
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

// ─── Browser helper (mesmo padrão de batismo/list-pdf.ts) ───────────────────────
async function launchBrowser() {
  const isVercel = process.env.VERCEL === "1" || !!process.env.AWS_LAMBDA_FUNCTION_NAME;

  if (isVercel) {
    const chromium = (await import("@sparticuz/chromium")).default;
    const puppeteer = (await import("puppeteer-core")).default;
    const executablePath = await chromium.executablePath();
    return puppeteer.launch({
      args: chromium.args,
      executablePath,
      headless: true,
    });
  }

  const puppeteer = (await import("puppeteer")).default;
  return puppeteer.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
}

function buildTableRows(entries: PdfEntry[]): string {
  if (entries.length === 0) {
    return `<tr><td colspan="4" class="empty">Nenhum consagrado nesta categoria.</td></tr>`;
  }
  return entries
    .map(
      (p, i) => `
      <tr class="${i % 2 === 0 ? "even" : "odd"}">
        <td class="center">${i + 1}</td>
        <td>${capitalizeWords(p.name)}</td>
        <td>${p.rede || "-"}</td>
        <td class="center">${p.nextRole || "-"}</td>
      </tr>`
    )
    .join("");
}

function buildHTML(
  dataFormatada: string,
  sections: Section[],
  logoBase64: string
): string {
  const totalMembers = sections.reduce((acc, s) => acc + s.entries.length, 0);
  const logoTag = logoBase64
    ? `<img src="${logoBase64}" alt="Logo" />`
    : `<div class="logo-placeholder"></div>`;

  const header = (badge: string) => `
    <div class="page-header">
      ${logoTag}
      <div class="header-text">
        <h1>Relatório de Consagrações</h1>
        <p>Consagração de ${dataFormatada}</p>
      </div>
      <div class="header-badge">${badge}</div>
    </div>`;

  const table = (entries: PdfEntry[], title: string, titleClass = "all") => `
    <div class="section">
      <div class="section-title ${titleClass}">${title}</div>
      <table>
        <thead>
          <tr>
            <th class="center" style="width:36px">#</th>
            <th style="width:44%">Nome</th>
            <th style="width:30%">Rede</th>
            <th class="center" style="width:16%">Cargo</th>
          </tr>
        </thead>
        <tbody>${buildTableRows(entries)}</tbody>
        <tfoot><tr><td colspan="4">Total: ${entries.length}</td></tr></tfoot>
      </table>
    </div>`;

  const body = sections.length === 0
    ? `<div class="section"><p class="empty">Nenhum consagrado cadastrado.</p></div>`
    : sections
        .map((s, i) => `<div class="${i === 0 ? "" : "page-break"}"> ${header(s.entries.length > 0 ? `${s.entries.length} consagrados` : "0 consagrados")}${table(s.entries, s.title)} </div>`)
        .join("");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: Arial, sans-serif; font-size: 11px; color: #111827; background: #fff; }

    .page-header {
      background: #1e3a5f;
      padding: 16px 40px;
      display: flex;
      align-items: center;
      gap: 20px;
      margin-bottom: 24px;
    }
    .page-header img {
      height: 60px; width: 60px;
      object-fit: contain;
      border-radius: 8px;
      background: #fff;
      padding: 4px;
    }
    .logo-placeholder {
      height: 60px; width: 60px;
      border-radius: 8px;
      background: rgba(255,255,255,0.15);
    }
    .header-text { flex: 1; }
    .header-text h1 { color: #fff; font-size: 20px; font-weight: 700; }
    .header-text p  { color: #93c5fd; font-size: 12px; margin-top: 4px; }
    .header-badge {
      background: rgba(255,255,255,0.15);
      color: #fff; border-radius: 20px;
      padding: 6px 14px; font-size: 11px;
      font-weight: 600; white-space: nowrap;
    }

    .section { padding: 0 40px; margin-bottom: 32px; }
    .section-title {
      font-size: 13px; font-weight: 700;
      padding-bottom: 6px;
      border-bottom: 2px solid currentColor;
      margin-bottom: 0;
    }
    .section-title.all   { color: #1e3a5f; }
    .section-title.men   { color: #1d4ed8; }
    .section-title.women { color: #be185d; }

    table { width: 100%; border-collapse: collapse; }
    thead tr { background: #e8f0fe; }
    thead th {
      padding: 6px 8px; text-align: left;
      font-size: 9px; font-weight: 700;
      color: #1e3a5f; text-transform: uppercase; letter-spacing: 0.5px;
    }
    thead th.center { text-align: center; }
    tbody tr.even { background: #f8fafc; }
    tbody tr.odd  { background: #ffffff; }
    tbody tr td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; font-size: 10px; }
    tbody tr td.center { text-align: center; }
    td.empty { text-align: center; color: #6b7280; font-style: italic; padding: 16px; }
    tfoot tr { background: #e8f0fe; }
    tfoot td { padding: 5px 8px; font-size: 9px; font-weight: 700; color: #1e3a5f; text-align: right; }

    .page-break { break-before: page; }
  </style>
</head>
<body>
  ${body}
</body>
</html>`;
}

// ─── Handler ──────────────────────────────────────────────────────────────────
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método não permitido" });
  }

  let browser;
  try {
    const { data, date } = req.body as {
      data: Record<string, Consagrado[]> | Consagrado[];
      date?: string;
    };

    const sortOrder = (req.body as { sortOrder?: PdfSortOrder }).sortOrder || "alfabetica";

    if (!data || (Array.isArray(data) && data.length === 0)) {
      return res.status(400).json({ error: "Nenhum consagrado para gerar o PDF." });
    }

    const sortedDateStr = date
      ? new Date(date)
      : new Date();
    const dataFormatada = isNaN(sortedDateStr.getTime())
      ? date || "-"
      : sortedDateStr.toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });

    const sections = groupConsagrados(
      data as Record<string, Consagrado[]>,
      sortOrder
    );

    const logo = logoToBase64();
    const html = buildHTML(dataFormatada, sections, logo);

    browser = await launchBrowser();
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdfUint8 = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "36px", left: "0" },
      displayHeaderFooter: true,
      headerTemplate: `<span></span>`,
      footerTemplate: `
        <div style="width:100%;font-size:8px;color:#9ca3af;font-family:Arial,sans-serif;
                     display:flex;justify-content:space-between;padding:0 40px;">
          <span>Gerado em ${new Date().toLocaleDateString("pt-BR")}</span>
          <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
        </div>`,
    });

    const pdfBuffer = Buffer.from(pdfUint8);
    const safeData = dataFormatada.replace(/\//g, "-");
    const fileName = `relatorio-consagracao-${safeData}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    res.setHeader("Cache-Control", "no-cache, no-store");
    return res.status(200).end(pdfBuffer);
  } catch (err) {
    console.error("=== ERRO LISTA PDF CONGRAGACAO ===", err);
    return res.status(500).json({
      error: "Erro interno ao gerar PDF de consagração",
      detail: err instanceof Error ? err.message : String(err),
    });
  } finally {
    if (browser) await browser.close();
  }
}

// Aumenta o timeout da rota (Puppeteer pode demorar um pouco)
export const config = {
  api: { responseLimit: false },
  maxDuration: 30,
};

export default handler;