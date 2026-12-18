// =========================================================
// قراءة جداول Excel (.xlsx) وCSV، وكتابة ملف Excel بسيط (نموذج الاستيراد)، دون أي مكتبة خارجية:
// ملف xlsx هو أرشيف zip فيه XML، والمتصفح يفك الضغط بنفسه (DecompressionStream).
// =========================================================
// ---------- فك أرشيف zip (الملفات التي نحتاجها فقط) ----------
async function inflate(d) {
    const s = new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(s).arrayBuffer());
}
async function unzip(buf, want) {
    const u8 = new Uint8Array(buf);
    const v = new DataView(buf);
    let end = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--)
        if (v.getUint32(i, true) === 0x06054b50) {
            end = i;
            break;
        }
    if (end < 0)
        throw new Error('الملف ليس ملف Excel صالحاً.');
    const count = v.getUint16(end + 10, true);
    let p = v.getUint32(end + 16, true);
    const out = new Map();
    const dec = new TextDecoder();
    for (let k = 0; k < count && v.getUint32(p, true) === 0x02014b50; k++) {
        const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
        const nLen = v.getUint16(p + 28, true), xLen = v.getUint16(p + 30, true), cLen = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true);
        const name = dec.decode(u8.subarray(p + 46, p + 46 + nLen));
        p += 46 + nLen + xLen + cLen;
        if (!want(name))
            continue;
        const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
        const data = u8.subarray(start, start + size);
        if (method === 0)
            out.set(name, data);
        else if (method === 8)
            out.set(name, await inflate(data));
        else
            throw new Error('صيغة ضغط غير مدعومة. احفظ الملف من Excel بصيغة xlsx عادية.');
    }
    return out;
}
const xml = (b) => (b ? new DOMParser().parseFromString(new TextDecoder().decode(b), 'application/xml') : null);
const tags = (n, t) => Array.from(n.getElementsByTagName(t));
const colIndex = (ref) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** أول ورقة في ملف Excel، صفوفاً من النصوص */
export async function readXlsx(buf) {
    const files = await unzip(buf, (n) => /^xl\/(sharedStrings|workbook)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/.test(n));
    // الورقة الأولى بترتيب المصنّف
    let sheet = 'xl/worksheets/sheet1.xml';
    const wb = xml(files.get('xl/workbook.xml')), rels = xml(files.get('xl/_rels/workbook.xml.rels'));
    const first = wb && tags(wb, 'sheet')[0];
    const rid = first?.getAttribute('r:id') || first?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const target = rid && rels && tags(rels, 'Relationship').find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
    if (target)
        sheet = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
    if (!files.has(sheet))
        sheet = [...files.keys()].filter((k) => k.startsWith('xl/worksheets/')).sort()[0] || sheet;
    const doc = xml(files.get(sheet));
    if (!doc)
        throw new Error('لم نجد ورقة في الملف.');
    const ss = xml(files.get('xl/sharedStrings.xml'));
    const shared = ss ? tags(ss, 'si').map((si) => tags(si, 't').map((t) => t.textContent || '').join('')) : [];
    const grid = [];
    for (const row of tags(doc, 'row')) {
        const r = Number(row.getAttribute('r') || grid.length + 1) - 1;
        const line = [];
        tags(row, 'c').forEach((c, i) => {
            const ref = c.getAttribute('r');
            const ci = ref ? colIndex(ref) : i;
            const t = c.getAttribute('t');
            const val = tags(c, 'v')[0]?.textContent ?? '';
            line[ci] = t === 's' ? shared[Number(val)] ?? '' : t === 'inlineStr' ? tags(c, 't').map((x) => x.textContent || '').join('') : t === 'b' ? (val === '1' ? 'نعم' : 'لا') : val;
        });
        grid[r] = Array.from(line, (x) => (x ?? '').trim());
    }
    return Array.from(grid, (x) => x ?? []);
}
/** CSV (فاصلة أو فاصلة منقوطة أو Tab) مع علامات التنصيص */
export function readCsv(text) {
    const s = text.replace(/^﻿/, '');
    const head = s.split(/\r?\n/, 1)[0];
    const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (q) {
            if (ch === '"' && s[i + 1] === '"') {
                cell += '"';
                i++;
            }
            else if (ch === '"')
                q = false;
            else
                cell += ch;
        }
        else if (ch === '"')
            q = true;
        else if (ch === sep) {
            row.push(cell.trim());
            cell = '';
        }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && s[i + 1] === '\n')
                i++;
            row.push(cell.trim());
            rows.push(row);
            row = [];
            cell = '';
        }
        else
            cell += ch;
    }
    if (cell || row.length) {
        row.push(cell.trim());
        rows.push(row);
    }
    return rows;
}
export async function readSheet(file) {
    if (/\.xlsx$/i.test(file.name))
        return readXlsx(await file.arrayBuffer());
    if (/\.(csv|txt)$/i.test(file.name))
        return readCsv(await file.text());
    if (/\.xls$/i.test(file.name))
        throw new Error('صيغة xls القديمة غير مدعومة. افتح الملف في Excel واحفظه بصيغة xlsx.');
    throw new Error('اختر ملف Excel (xlsx) أو CSV.');
}
// ---------- كتابة ملف Excel بسيط (بلا ضغط) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
} return t; })();
const crc32 = (d) => { let c = 0xffffffff; for (const b of d)
    c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
    const enc = new TextEncoder();
    const parts = [], central = [];
    let offset = 0;
    for (const [name, text] of files) {
        const n = enc.encode(name), d = enc.encode(text), crc = crc32(d);
        const local = new Uint8Array(30 + n.length), lv = new DataView(local.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, d.length, true);
        lv.setUint32(22, d.length, true);
        lv.setUint16(26, n.length, true);
        local.set(n, 30);
        const cen = new Uint8Array(46 + n.length), cv = new DataView(cen.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, d.length, true);
        cv.setUint32(24, d.length, true);
        cv.setUint16(28, n.length, true);
        cv.setUint32(42, offset, true);
        cen.set(n, 46);
        parts.push(local, d);
        central.push(cen);
        offset += local.length + d.length;
    }
    const size = central.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array(22), ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, size, true);
    ev.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i) => { let s = ''; for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
/** ملف Excel من الصفوف: الصف الأول عناوين بخط عريض، والورقة من اليمين إلى اليسار */
export function writeXlsx(rows, sheetName = 'الأصناف') {
    const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
        const ref = `${colName(ci)}${ri + 1}`, st = ri === 0 ? ' s="1"' : '';
        return /^\d{1,12}$/.test(v) && ri > 0 ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t>${esc(v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    const widths = (rows[0] || []).map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${i === 1 ? 30 : 18}" customWidth="1"/>`).join('');
    return zip([
        ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
        ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
        ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
        ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
        ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>'],
        ['xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${body}</sheetData></worksheet>`],
    ]);
}
