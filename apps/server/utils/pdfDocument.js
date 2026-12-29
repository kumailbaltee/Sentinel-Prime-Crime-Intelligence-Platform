/**
 * Shared PDF plumbing for Sentinel Prime.
 *
 * Every downloadable artefact the platform produces — the Module 7 forensic
 * certificate and the Module 12 analytical reports — is rendered through this
 * module so that all of them are byte-identical in structure: a real PDF 1.3
 * file with a header, a catalog, correctly offset cross-reference table and a
 * trailer. That is what makes a downloaded file open in Adobe Reader, Chrome,
 * Edge and Preview instead of being rejected as corrupt.
 *
 * Only the 14 standard PDF fonts are used, so no font files have to ship with
 * the service and no external rendering step is needed.
 */
const PDFDocument = require('pdfkit');

const PAGE = { size: 'A4', width: 595.28, height: 841.89, margin: 50 };
const CONTENT_WIDTH = PAGE.width - PAGE.margin * 2;

const COLORS = {
    ink: '#1f2937',
    muted: '#64748b',
    accent: '#4338ca',
    accentSoft: '#eef2ff',
    rule: '#e2e8f0',
    header: '#1e3a5f',
    headerInk: '#ffffff',
    stripe: '#f8fafc',
    warn: '#b45309',
    danger: '#dc2626',
    ok: '#16a34a'
};

/**
 * The standard fonts render through WinAnsi. Anything outside that codepage
 * (emoji, arrows, box drawing) would be drawn as a black box or dropped, so
 * user and database text is normalised before it reaches the page.
 */
const sanitize = (value) => String(value == null ? '' : value)
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00a0\u200b-\u200f\u2028\u2029]/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[^\u0009\u000a\u000d\u0020-\u00ff]/g, '?');

/** Truncate to `max` characters without splitting a word in half. */
const truncate = (value, max) => {
    const text = sanitize(value);
    if (text.length <= max) return text;
    const cut = text.slice(0, max);
    const space = cut.lastIndexOf(' ');
    return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trim()}…`;
};

/** Wrap `text` into lines no wider than `width` points at `size` pt. */
const wrap = (doc, text, width, size) => {
    doc.fontSize(size);
    const out = [];
    let line = '';
    sanitize(text).split(/\s+/).forEach((word) => {
        if (!word) return;
        const candidate = line ? `${line} ${word}` : word;
        if (doc.widthOfString(candidate) > width && line) {
            out.push(line);
            line = word;
        } else {
            line = candidate;
        }
    });
    if (line) out.push(line);
    return out.length ? out : [''];
};

/**
 * Create a document with the Sentinel Prime page furniture already installed.
 *
 * `onFooter` is invoked once per page after the body is written, so page
 * numbers and the generation stamp sit below the last line of content.
 */
const createDocument = ({ title, subject, author = 'Sentinel Prime Crime Intelligence Platform' }) => {
    const doc = new PDFDocument({
        size: PAGE.size,
        margin: PAGE.margin,
        bufferPages: true,
        info: {
            Title: sanitize(title) || 'Sentinel Prime report',
            Subject: sanitize(subject) || '',
            Author: author,
            Creator: 'Sentinel Prime',
            Producer: 'Sentinel Prime PDF renderer'
        },
        autoFirstPage: true
    });
    doc.font('Helvetica');
    return doc;
};

/** Render a document body to a Buffer. */
const collect = (doc) => new Promise((resolve, reject) => {
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
});

/** Top band: product name on the left, document title on the right. */
const drawHeader = (doc, { title, subtitle }) => {
    const { left, right, top } = { left: PAGE.margin, right: PAGE.margin, top: PAGE.margin };
    const width = CONTENT_WIDTH;

    doc.rect(left, top, width, 46).fill(COLORS.header);
    doc.fillColor(COLORS.headerInk).font('Helvetica-Bold').fontSize(15);
    doc.text(truncate(title, 70), left + 14, top + 13, { width: width - 28, align: 'left', lineBreak: false });

    doc.font('Helvetica').fontSize(7.5).fillColor('#c7d2fe');
    doc.text('SENTINEL PRIME  |  CRIME INTELLIGENCE PLATFORM', left + 14, top + 31, {
        width: width - 28, align: 'left', lineBreak: false
    });

    let y = top + 58;
    if (subtitle) {
        doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.muted);
        doc.text(sanitize(subtitle), left, y, { width });
        y = doc.y + 6;
    }
    doc.fillColor(COLORS.ink);
    return y;
};

/** Section heading with a rule underneath. */
const sectionTitle = (doc, text, y) => {
    const left = PAGE.margin;
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLORS.accent);
    doc.text(sanitize(text).toUpperCase(), left, y, { width: CONTENT_WIDTH, characterSpacing: 0.6 });
    const after = doc.y + 3;
    doc.moveTo(left, after).lineTo(left + CONTENT_WIDTH, after).lineWidth(1).stroke(COLORS.rule);
    doc.fillColor(COLORS.ink);
    return after + 8;
};

/** Label / value pairs laid out as a two-column block. */
const keyValueBlock = (doc, rows, y, labelWidth = 150) => {
    const left = PAGE.margin;
    let cursor = y;
    rows.forEach(([label, value]) => {
        const lines = wrap(doc, value == null || value === '' ? '-' : value, CONTENT_WIDTH - labelWidth, 9);
        doc.font('Helvetica-Bold').fontSize(9).fillColor(COLORS.muted);
        doc.text(sanitize(label).toUpperCase(), left, cursor, { width: labelWidth, lineBreak: false });
        doc.font('Helvetica').fontSize(9).fillColor(COLORS.ink);
        doc.text(lines.join('\n'), left + labelWidth, cursor, { width: CONTENT_WIDTH - labelWidth });
        cursor = Math.max(doc.y, cursor + 12) + 4;
    });
    return cursor + 4;
};

/**
 * A bordered table. `columns` are `{ key, label, width?, align? }`; rows are
 * plain objects. The header repeats on every page the table spills onto.
 */
const table = (doc, columns, rows, y, { fontSize = 8.5, zebra = true } = {}) => {
    const left = PAGE.margin;
    const pad = 5;
    const widths = columns.map(c => c.width);
    const total = widths.reduce((a, b) => a + b, 0);
    const scaleX = total > CONTENT_WIDTH ? CONTENT_WIDTH / total : 1;
    const colWidths = widths.map(w => w * scaleX);

    const rowHeight = (cells) => {
        let max = 1;
        cells.forEach((cell, i) => {
            doc.fontSize(fontSize);
            const lines = wrap(doc, cell, colWidths[i] - pad * 2, fontSize);
            max = Math.max(max, lines.length);
        });
        return max * (fontSize + 2.5) + pad * 2;
    };

    const drawRow = (cells, top, opts) => {
        const height = rowHeight(cells);
        if (opts.header) {
            doc.rect(left, top, CONTENT_WIDTH, height).fill(COLORS.header);
        } else if (opts.stripe) {
            doc.rect(left, top, CONTENT_WIDTH, height).fill(COLORS.stripe);
        }
        let x = left;
        cells.forEach((cell, i) => {
            doc.font(opts.header ? 'Helvetica-Bold' : 'Helvetica')
                .fontSize(fontSize)
                .fillColor(opts.header ? COLORS.headerInk : COLORS.ink);
            const lines = wrap(doc, cell, colWidths[i] - pad * 2, fontSize);
            doc.text(lines.join('\n'), x + pad, top + pad, {
                width: colWidths[i] - pad * 2,
                align: opts.header ? 'left' : (columns[i].align || 'left'),
                lineGap: 1
            });
            x += colWidths[i];
        });
        if (!opts.header) {
            doc.moveTo(left, top + height).lineTo(left + CONTENT_WIDTH, top + height)
                .lineWidth(0.5).stroke(COLORS.rule);
        }
        return height;
    };

    let cursor = y;
    cursor += drawRow(columns.map(c => c.label), cursor, { header: true });

    if (!rows.length) {
        doc.font('Helvetica-Oblique').fontSize(fontSize).fillColor(COLORS.muted);
        doc.text('No records for the selected filters.', left + pad, cursor + pad, { width: CONTENT_WIDTH });
        doc.fillColor(COLORS.ink);
        return doc.y + 8;
    }

    rows.forEach((row, idx) => {
        const cells = columns.map(c => (row[c.key] == null ? '-' : String(row[c.key])));
        const height = rowHeight(cells);
        if (cursor + height > PAGE.height - PAGE.margin - 24) {
            doc.addPage();
            cursor = PAGE.margin;
            cursor += drawRow(columns.map(c => c.label), cursor, { header: true });
        }
        cursor += drawRow(cells, cursor, { stripe: zebra && idx % 2 === 1 });
    });

    return cursor + 8;
};

/** Horizontal bar chart — counts with labels, no invented values. */
const barChart = (doc, data, y, { unit = '', color = COLORS.accent, maxBars = 8, labelWidth = 130 } = {}) => {
    const left = PAGE.margin;
    const items = data.filter(d => d && d.label != null).slice(0, maxBars);
    if (!items.length) {
        doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.muted);
        doc.text('No data recorded for the selected filters.', left, y, { width: CONTENT_WIDTH });
        doc.fillColor(COLORS.ink);
        return doc.y + 8;
    }

    const peak = Math.max(...items.map(d => Number(d.value) || 0), 1);
    const barMax = CONTENT_WIDTH - labelWidth - 54;
    let cursor = y;

    items.forEach((item) => {
        if (cursor + 20 > PAGE.height - PAGE.margin - 24) {
            doc.addPage();
            cursor = PAGE.margin;
        }
        const value = Number(item.value) || 0;
        const width = Math.max(2, (value / peak) * barMax);

        doc.font('Helvetica').fontSize(8.5).fillColor(COLORS.ink);
        doc.text(truncate(item.label, 26), left, cursor + 1, { width: labelWidth - 6, lineBreak: false });

        doc.rect(left + labelWidth, cursor + 1, barMax, 11).fill('#f1f5f9');
        doc.rect(left + labelWidth, cursor + 1, width, 11).fill(item.color || color);

        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(COLORS.ink);
        doc.text(`${value}${unit}`, left + labelWidth + barMax + 6, cursor + 1, {
            width: 48, align: 'left', lineBreak: false
        });
        cursor += 17;
    });

    doc.fillColor(COLORS.ink);
    return cursor + 6;
};

/**
 * Column chart for a time series — used for the crime trend. Each point is
 * `{ label, value }`; the axis labels are thinned so they never overlap.
 */
const columnChart = (doc, data, y, { unit = '', height = 120, color = COLORS.accent } = {}) => {
    const left = PAGE.margin;
    const items = (data || []).filter(d => d && d.label != null);
    if (!items.length) {
        doc.font('Helvetica-Oblique').fontSize(9).fillColor(COLORS.muted);
        doc.text('No records for the selected period.', left, y, { width: CONTENT_WIDTH });
        doc.fillColor(COLORS.ink);
        return doc.y + 8;
    }

    const baseline = y + height;
    const slot = CONTENT_WIDTH / items.length;
    const barWidth = Math.max(4, Math.min(34, slot * 0.62));
    const peak = Math.max(...items.map(d => Number(d.value) || 0), 1);

    doc.moveTo(left, baseline).lineTo(left + CONTENT_WIDTH, baseline).lineWidth(1).stroke(COLORS.rule);

    items.forEach((item, i) => {
        const value = Number(item.value) || 0;
        const h = Math.max(value > 0 ? 2 : 0, (value / peak) * (height - 16));
        const x = left + i * slot + (slot - barWidth) / 2;
        doc.rect(x, baseline - h, barWidth, h).fill(item.color || color);

        if (value > 0) {
            doc.font('Helvetica-Bold').fontSize(7).fillColor(COLORS.ink);
            doc.text(String(value), x - 6, baseline - h - 10, { width: barWidth + 12, align: 'center', lineBreak: false });
        }

        // Thin the x-axis labels — a twelve-month axis cannot legibly carry
        // every month name at this width.
        const step = Math.ceil(items.length / 8);
        if (i % step === 0) {
            doc.font('Helvetica').fontSize(6.5).fillColor(COLORS.muted);
            doc.text(truncate(item.label, 8), x - 8, baseline + 4, { width: barWidth + 16, align: 'center', lineBreak: false });
        }
    });

    doc.font('Helvetica').fontSize(6.5).fillColor(COLORS.muted);
    if (unit) doc.text(`peak ${peak}${unit}`, left, baseline + 15, { width: CONTENT_WIDTH, align: 'right', lineBreak: false });

    doc.fillColor(COLORS.ink);
    return baseline + 26;
};

/** Key statistic tiles across the page width. */
const statRow = (doc, stats, y) => {
    const left = PAGE.margin;
    const gap = 8;
    const tileWidth = (CONTENT_WIDTH - gap * (stats.length - 1)) / stats.length;
    let x = left;

    stats.forEach((stat) => {
        doc.rect(x, y, tileWidth, 46).fill(COLORS.accentSoft);
        doc.font('Helvetica-Bold').fontSize(15).fillColor(COLORS.accent);
        doc.text(sanitize(String(stat.value)), x + 8, y + 8, { width: tileWidth - 16, align: 'left', lineBreak: false });
        doc.font('Helvetica').fontSize(7).fillColor(COLORS.muted);
        doc.text(truncate(stat.label, 30).toUpperCase(), x + 8, y + 29, {
            width: tileWidth - 16, align: 'left', lineBreak: false, characterSpacing: 0.4
        });
        x += tileWidth + gap;
    });

    doc.fillColor(COLORS.ink);
    return y + 56;
};

/**
 * Start a new page when `y` has no room left for `needed` more points.
 *
 * Every controller drives the layout with an explicit cursor, so this is the
 * one place that decides when the cursor has run off the page. When a page is
 * added, `onNewPage` is invoked with the fresh top margin so the caller can
 * redraw its header and return the new cursor.
 */
const ensureSpace = (doc, y, needed = 60, onNewPage) => {
    if (y + needed > PAGE.height - PAGE.margin - 24) {
        doc.addPage();
        return typeof onNewPage === 'function' ? onNewPage(PAGE.margin) : PAGE.margin;
    }
    return y;
};

/**
 * Stamp the generation time and a real page number onto every buffered page.
 *
 * Must run after the body is complete and before `collect()` ends the
 * document. The bottom margin is dropped for the duration of the pass so the
 * footer can sit below the printable area without triggering pdfkit's
 * auto-pagination.
 */
const stampFooter = (doc, { note = '' } = {}) => {
    const generated = new Date().toUTCString();
    const range = doc.bufferedPageRange();
    const bottom = PAGE.height - 26;

    for (let i = 0; i < range.count; i++) {
        doc.switchToPage(i);
        const savedBottom = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;

        doc.save();
        doc.moveTo(PAGE.margin, bottom - 8)
            .lineTo(PAGE.margin + CONTENT_WIDTH, bottom - 8)
            .lineWidth(0.5).stroke(COLORS.rule);
        doc.font('Helvetica').fontSize(6.5).fillColor(COLORS.muted);
        doc.text(
            `Generated ${generated}${note ? `  |  ${sanitize(note)}` : ''}`,
            PAGE.margin, bottom, { width: CONTENT_WIDTH - 90, align: 'left', lineBreak: false }
        );
        doc.text(
            `Page ${i + 1} of ${range.count}`,
            PAGE.margin + CONTENT_WIDTH - 90, bottom,
            { width: 90, align: 'right', lineBreak: false }
        );
        doc.restore();

        doc.page.margins.bottom = savedBottom;
        doc.fillColor(COLORS.ink);
    }

    // Leave the cursor on the last page so any further call behaves sanely.
    if (range.count > 0) doc.switchToPage(range.count - 1);
    doc.font('Helvetica').fillColor(COLORS.ink);
};

module.exports = {
    PAGE,
    CONTENT_WIDTH,
    COLORS,
    createDocument,
    collect,
    sanitize,
    truncate,
    wrap,
    drawHeader,
    sectionTitle,
    keyValueBlock,
    table,
    barChart,
    columnChart,
    statRow,
    ensureSpace,
    stampFooter
};
