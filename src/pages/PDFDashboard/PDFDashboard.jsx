import React, { useState, useEffect, useCallback } from "react";
import Layout from "../../component/Layout";
import { getData } from "../../utils/CommonApi";
import "./dashboard.css";

// ─── Utilities ────────────────────────────────────────────────────────────────
const fmt      = n => n?.toLocaleString() ?? "—";
const fmtBytes = b => { if (!b) return "—"; return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : (b / 1024).toFixed(0) + " KB"; };
const fmtDate  = s => { if (!s) return "—"; return new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); };

// ─── CSV Export ───────────────────────────────────────────────────────────────
function exportToCSV(data) {
  const rows = [["Folder", "File Name", "Pages", "Size (KB)", "Last Modified"]];
  // data.folders.forEach(f => {
    (data?.folders || []).forEach(f => {
    f.pdfs.forEach(p => {
      rows.push([f.name, p.name, p.pages, Math.round(p.size / 1024), fmtDate(p.lastModified)]);
    });
  });
  rows.push([], ["SUMMARY"], ["Total Folders", data.totalFolders], ["Total PDFs", data.totalPdfs], ["Total Pages", data.totalPages]);
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  a.download = `PDF_Report_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

// ─── Donut SVG ────────────────────────────────────────────────────────────────
const ACCENT = ["#4B6BFB", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6"];

function DonutChart({ folders }) {
  const size = 140, cx = 70, cy = 70, r = 52, stroke = 15;
  const total = folders.reduce((s, f) => s + f.pdfCount, 0);
  if (!total) return null;
  let angle = -90;
  const arcs = folders.map((f, i) => {
    const sweep = (f.pdfCount / total) * 360;
    const r1 = (angle * Math.PI) / 180, r2 = ((angle + sweep) * Math.PI) / 180;
    const x1 = cx + r * Math.cos(r1), y1 = cy + r * Math.sin(r1);
    const x2 = cx + r * Math.cos(r2), y2 = cy + r * Math.sin(r2);
    const path = `M${x1},${y1} A${r},${r} 0 ${sweep > 180 ? 1 : 0},1 ${x2},${y2}`;
    angle += sweep;
    return { path, color: ACCENT[i % ACCENT.length] };
  });
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {arcs.map((a, i) => (
        <path key={i} d={a.path} fill="none" stroke={a.color} strokeWidth={stroke} strokeLinecap="round" opacity={0.9} />
      ))}
      <text x={cx} y={cy - 4} textAnchor="middle" fill="#111827" fontSize="20" fontWeight="700">{fmt(total)}</text>
      <text x={cx} y={cy + 14} textAnchor="middle" fill="#9ca3af" fontSize="9">TOTAL PDFs</text>
    </svg>
  );
}

// ─── PDF Preview Modal ────────────────────────────────────────────────────────
function PdfPreviewModal({ pdf, color, onClose }) {
  useEffect(() => {
    const h = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  return (
    <div className="pdf-modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="pdf-modal-box">
        <div className="pdf-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div className="pdf-modal-icon" style={{ background: `${color}15`, border: `1px solid ${color}33` }}>
              <i className="fa-solid fa-file-pdf" style={{ color, fontSize: 22 }}></i>
            </div>
            <div>
              <div className="pdf-modal-filename">{pdf.name}</div>
              <div className="pdf-modal-folder">
                <i className="fa-solid fa-folder" style={{ marginRight: 5, color }}></i>{pdf.folder}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="pdf-modal-close">
            <i className="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div className="pdf-modal-grid">
          {[
            { l: "Pages",         v: pdf.pages,              icon: "fa-book-open",   c: color },
            { l: "File Size",     v: fmtBytes(pdf.size),     icon: "fa-floppy-disk", c: "#4B6BFB" },
            { l: "Last Modified", v: fmtDate(pdf.lastModified), icon: "fa-calendar", c: "#F59E0B" },
            { l: "Folder",        v: pdf.folder,             icon: "fa-folder",      c: "#10B981" },
          ].map(({ l, v, icon, c }) => (
            <div key={l} className="pdf-modal-stat">
              <div className="pdf-modal-stat-label">
                <i className={`fa-solid ${icon}`} style={{ marginRight: 5, color: c }}></i>{l}
              </div>
              <div className="pdf-modal-stat-value" style={{ color: c }}>{v}</div>
            </div>
          ))}
        </div>
        <div className="pdf-modal-hint">
          <i className="fa-solid fa-circle-info" style={{ marginRight: 6, color: "#4B6BFB" }}></i>
          SharePoint-hosted PDF. Navigate to SharePoint to open the full document.
        </div>
      </div>
    </div>
  );
}

// ─── Folder Card ──────────────────────────────────────────────────────────────
function FolderCard({ folder, color, totalPdfs, onPreview }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const share = totalPdfs ? Math.round((folder.pdfCount / totalPdfs) * 100) : 0;
  // const filtered = folder.pdfs.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  // const filtered = (folder.pdfs || []).filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
const filtered = (folder.pdfs || []).filter(p =>
  (p.name || "").toLowerCase().includes(search.toLowerCase())
);
  return (
    <div className="folder-card-full">
      {/* ── Card header with color accent ── */}
      <div className="folder-card-header" style={{ borderLeft: `4px solid ${color}` }}>
        <div className="folder-card-title-row">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div className="folder-card-icon" style={{ background: `${color}15` }}>
              <i className="fa-solid fa-folder" style={{ color, fontSize: 16 }}></i>
            </div>
            <div>
              <div className="folder-card-name">{folder.name}</div>
              <div className="folder-card-sub">SharePoint Folder</div>
            </div>
          </div>
          <button
            onClick={() => setOpen(!open)}
            className="btnOutline"
            style={{ borderColor: color, color }}>
            {open
              ? <><i className="fa-solid fa-chevron-up" style={{ marginRight: 4 }}></i>Hide</>
              : <><i className="fa-solid fa-chevron-down" style={{ marginRight: 4 }}></i>Files</>}
          </button>
        </div>

        {/* ── 3 stat mini-boxes ── */}
        <div className="folder-stat-grid">
          <div className="folder-stat-box">
            <div className="folder-stat-label">PDF Files</div>
            <div className="folder-stat-value" style={{ color }}>{folder.pdfCount}</div>
          </div>
          <div className="folder-stat-box">
            <div className="folder-stat-label">Total Pages</div>
            <div className="folder-stat-value" style={{ color: "#4B6BFB" }}>{folder.totalPages}</div>
          </div>
          <div className="folder-stat-box">
            <div className="folder-stat-label">Share</div>
            <div className="folder-stat-value" style={{ color: "#F59E0B" }}>{share}%</div>
          </div>
        </div>

        {/* ── Share progress bar ── */}
        <div className="folder-share-bar">
          <div className="folder-share-fill" style={{ width: `${share}%`, background: color }} />
        </div>
      </div>

      {/* ── File list (expandable) ── */}
      {open && (
        <div className="folder-file-section">
          <div className="folder-search-wrap">
            <div style={{ position: "relative" }}>
              <i className="fa-solid fa-magnifying-glass folder-search-icon"></i>
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search files..."
                className="folder-search-input"
              />
            </div>
          </div>
          <div className="folder-file-table-wrap">
            <table className="folder-file-table">
              <thead>
                <tr>
                  {["File Name", "Pages", "Size", "Modified", ""].map(h => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={5} className="folder-no-results">No files match "{search}"</td></tr>
                ) : filtered.map(pdf => (
                  <tr key={pdf.id}>
                    <td className="folder-file-name">
                      <i className="fa-solid fa-file-pdf" style={{ flexShrink: 0, color }}></i>
                      <span>{pdf.name}</span>
                    </td>
                    <td className="folder-file-pages" style={{ color }}>{pdf.pages}</td>
                    <td className="folder-file-meta">{fmtBytes(pdf.size)}</td>
                    <td className="folder-file-meta">{fmtDate(pdf.lastModified)}</td>
                    <td>
                      <button
                        onClick={() => onPreview(pdf, color)}
                        className="btnOutline"
                        style={{ borderColor: color, color, padding: "3px 10px", fontSize: 10 }}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function PDFDashboard() {
  const [data,        setData]        = useState(null);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [preview,     setPreview]     = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const res = await getData("/sharepoint/dashboard");
      setData(res);
      setLastRefresh(new Date());
    } catch (e) {
      setError(e?.message || "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // const avgPages = data ? Math.round(data.totalPages / (data.totalPdfs || 1)) : 0;
  // const maxPages = data ? Math.max(...data.folders.map(f => f.totalPages)) : 1;
  // const maxPdfs  = data ? Math.max(...data.folders.map(f => f.pdfCount))  : 1;


  const folders = data?.folders || [];

const avgPages = data ? Math.round(data.totalPages / (data.totalPdfs || 1)) : 0;
const maxPages = folders.length ? Math.max(...folders.map(f => f.totalPages)) : 1;
const maxPdfs  = folders.length ? Math.max(...folders.map(f => f.pdfCount))  : 1;


  return (
    <Layout>
      <div className="adaMainContainer">
        <div className="dashboardControlContainer">
          <div className="container">

            {/* ── Page Title ── */}
            <div className="row">
              <div className="col-12">
                <div className="pageTitle">
                  <h1>
                    <i className="fa-solid fa-file-pdf" style={{ marginRight: 10, color: "#4B6BFB" }}></i>
                    PDF Dashboard
                  </h1>
                  <div className="buttonContainer">
                    {data && (
                      <button
                        onClick={() => exportToCSV(data)}
                        className="add"
                        style={{ background: "#10B981", borderColor: "#10B981", cursor: "pointer" }}>
                        <i className="fa-solid fa-download"></i> Export CSV
                      </button>
                    )}
                    <button
                      onClick={fetchData}
                      disabled={loading}
                      className="add"
                      style={{ cursor: "pointer", marginLeft: 8, opacity: loading ? 0.6 : 1 }}>
                      <i className={`fa-solid fa-rotate${loading ? " fa-spin" : ""}`}></i> Refresh
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Error banner ── */}
            {error && (
              <div className="row">
                <div className="col-12">
                  <div className="pdf-error-banner">
                    <i className="fa-solid fa-circle-xmark" style={{ marginRight: 8, color: "#ef4444" }}></i>
                    {error}
                  </div>
                </div>
              </div>
            )}

            {/* ── Loading ── */}
            {loading && !data && (
              <div className="pdf-loading">
                <i className="fa-solid fa-rotate fa-spin" style={{ fontSize: 32, color: "#4B6BFB" }}></i>
                <div style={{ marginTop: 14, fontWeight: 600, color: "#6b7280" }}>Loading SharePoint data…</div>
              </div>
            )}

            {data && (<>

              {/* ── KPI Cards ── */}
              <section className="dashBoxContainerOuter">
                <div className="row">
                  {[
                    { icon: "fa-folder-open",  label: "Monitored Folders", value: data.totalFolders, color: "#4B6BFB", gradient: "linear-gradient(135deg,#4B6BFB,#818CF8)" },
                    { icon: "fa-file-pdf",      label: "Total PDF Files",   value: data.totalPdfs,    color: "#10B981", gradient: "linear-gradient(135deg,#10B981,#34D399)" },
                    { icon: "fa-book-open",     label: "Total Pages",       value: data.totalPages,   color: "#F59E0B", gradient: "linear-gradient(135deg,#F59E0B,#FCD34D)" },
                    { icon: "fa-chart-simple",  label: "Avg Pages / PDF",   value: avgPages,           color: "#EF4444", gradient: "linear-gradient(135deg,#EF4444,#F87171)" },
                  ].map(({ icon, label, value, color, gradient }) => (
                    <div className="col-12 col-lg-3" key={label}>
                      <div className="pdf-kpi-card" style={{ background: gradient }}>
                        <div className="pdf-kpi-icon-wrap">
                          <i className={`fa-solid ${icon}`}></i>
                        </div>
                        <div>
                          <div className="pdf-kpi-label">{label}</div>
                          <div className="pdf-kpi-value">{fmt(value)}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* ── Distribution + PDF Count + Pages + Summary ── */}
              <section className="dashGraphActivity" style={{ marginTop: 0 }}>
                <div className="row">

                  {/* Donut */}
                  <div className="col-12 col-lg-3">
                    <div className="dashGraphicContainerWhite">
                      <div className="heading">Distribution</div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                        {/* <DonutChart folders={data.folders} /> */}
                        <DonutChart folders={data?.folders || []} />
                        <div style={{ marginTop: 16, width: "100%" }}>
                          {(data?.folders || []).map((f, i) => (
                            <div key={f.id} className="pdf-legend-row">
                              <div className="pdf-legend-dot" style={{ background: ACCENT[i % ACCENT.length] }} />
                              <span className="pdf-legend-name">{f.name}</span>
                              <span className="pdf-legend-val" style={{ color: ACCENT[i % ACCENT.length] }}>{f.pdfCount}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* PDF Count bars */}
                  <div className="col-12 col-lg-3">
                    <div className="dashGraphicContainerWhite">
                      <div className="heading">PDF Count by Folder</div>
                      {(data?.folders || []).map((f, i) => (
                        <div key={f.id} className="progress-item">
                          <div className="progress-label">
                            <span>{f.name}</span>
                            <span style={{ color: ACCENT[i % ACCENT.length], fontWeight: 700 }}>{f.pdfCount}</span>
                          </div>
                          <div className="progress-bar-custom">
                            <div
                              className="progress-fill-custom"
                              style={{
                                width: `${maxPdfs ? (f.pdfCount / maxPdfs) * 100 : 0}%`,
                                background: ACCENT[i % ACCENT.length],
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Pages bars */}
                  <div className="col-12 col-lg-3">
                    <div className="dashGraphicContainerWhite">
                      <div className="heading">Total Pages by Folder</div>
                      {(data?.folders || []).map((f, i) => (
                        <div key={f.id} className="progress-item">
                          <div className="progress-label">
                            <span>{f.name}</span>
                            <span style={{ color: "#4B6BFB", fontWeight: 700 }}>{fmt(f.totalPages)}</span>
                          </div>
                          <div className="progress-bar-custom">
                            <div
                              className="progress-fill-custom"
                              style={{
                                width: `${maxPages ? (f.totalPages / maxPages) * 100 : 0}%`,
                                background: "linear-gradient(90deg,#4B6BFB,#818CF8)",
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Summary table */}
                  <div className="col-12 col-lg-3">
                    <div className="dashGraphicContainerWhite">
                      <div className="heading">Summary</div>
                      <table className="pdf-summary-table">
                        <colgroup>
                          <col style={{ width: "42%" }} />
                          <col style={{ width: "20%" }} />
                          <col style={{ width: "22%" }} />
                          <col style={{ width: "16%" }} />
                        </colgroup>
                        <thead>
                          <tr>
                            {["Folder", "Files", "Pages", "Avg"].map(h => <th key={h}>{h}</th>)}
                          </tr>
                        </thead>
                        <tbody>
                          {(data?.folders || []).map((f, i) => (
                            <tr key={f.id}>
                              <td>
                                <div className="pdf-summary-name">
                                  <span className="pdf-summary-dot" style={{ background: ACCENT[i % ACCENT.length] }} />
                                  <span>{f.name}</span>
                                </div>
                              </td>
                              <td style={{ color: ACCENT[i % ACCENT.length], fontWeight: 700 }}>{f.pdfCount}</td>
                              <td style={{ color: "#4B6BFB", fontWeight: 700 }}>{fmt(f.totalPages)}</td>
                              <td style={{ color: "#9ca3af" }}>{Math.round(f.totalPages / (f.pdfCount || 1))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="pdf-last-refresh">
                        <div className="pdf-last-refresh-label">Last Refreshed</div>
                        <div className="pdf-last-refresh-value">
                          <i className="fa-solid fa-clock" style={{ marginRight: 6, color: "#4B6BFB" }}></i>
                          {lastRefresh?.toLocaleTimeString() || "—"}
                        </div>
                      </div>
                    </div>
                  </div>

                </div>
              </section>

              {/* ── Folder Detail Cards ── */}
              <section style={{ marginTop: 24 }}>
                <div className="row">
                  <div className="col-12">
                    <div className="pdf-section-header">
                      <i className="fa-solid fa-folder-tree" style={{ marginRight: 7, color: "#4B6BFB" }}></i>
                      Folder Details — click <strong>Files</strong> to browse · click <strong>View</strong> for file info
                    </div>
                  </div>
                </div>
                <div className="row">
                  {(data?.folders || []).map((f, i) => (
                    <div className="col-12 col-lg-4 mb-3" key={f.id}>
                      <FolderCard
                        folder={f}
                        color={ACCENT[i % ACCENT.length]}
                        totalPdfs={data.totalPdfs}
                        onPreview={(pdf, color) => setPreview({ pdf, color })}
                      />
                    </div>
                  ))}
                </div>
              </section>

            </>)}

          </div>
        </div>
      </div>

      {/* ── PDF Preview Modal ── */}
      {preview && (
        <PdfPreviewModal
          pdf={preview.pdf}
          color={preview.color}
          onClose={() => setPreview(null)}
        />
      )}
    </Layout>
  );
}