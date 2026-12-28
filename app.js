/* SUNDAY 4.0 exp • Libro Cuantitativo Manual DApp */
(() => {
  'use strict';

  const state = {
    data: null,
    isLocalApi: false,
    equityMode: 'twr',
    ddMode: 'pct',
    calYear: 2026,
    calMonth: 11, // 0-indexed (11 = Diciembre)
    selectedDate: null,
    expandedTrades: new Set(),
    charts: {},
  };

  const MONTHS_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  const $ = (id) => document.getElementById(id);
  const fmtUsd = (v, signed = false) => {
    const n = Number(v || 0);
    const sign = signed ? (n > 0 ? '+' : (n < 0 ? '-' : '')) : (n < 0 ? '-' : '');
    return `${sign}$${Math.abs(n).toFixed(2)}`;
  };
  const fmtPct = (v, signed = false) => {
    const n = Number(v || 0);
    const sign = signed ? (n > 0 ? '+' : (n < 0 ? '-' : '')) : (n < 0 ? '-' : '');
    return `${sign}${Math.abs(n).toFixed(2)}%`;
  };
  const clsVal = (v) => (Number(v) > 0 ? 'pos' : Number(v) < 0 ? 'neg' : 'neu');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  function showToast(msg, kind = 'info') {
    const el = $('toast-bar');
    el.textContent = msg;
    el.className = `toast ${kind}`;
    el.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add('hidden'), 4500);
  }

  async function loadSnapshot(force = false) {
    // 1) Intenta API local en vivo (/api/snapshot); si no existe (GitHub Pages), usa data/libro_manual.json
    const bust = `?t=${Date.now()}`;
    try {
      const url = force ? `/api/snapshot${bust}&refresh=1` : `/api/snapshot${bust}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        const json = await res.json();
        state.isLocalApi = true;
        state.data = json;
        onDataLoaded();
        return;
      }
    } catch (_) {
      // Fallback a estático (GitHub Pages)
    }

    try {
      const resStatic = await fetch(`data/libro_manual.json${bust}`, { cache: 'no-store' });
      if (!resStatic.ok) throw new Error(`HTTP ${resStatic.status}`);
      const json = await resStatic.json();
      state.isLocalApi = false;
      state.data = json;
      onDataLoaded();
    } catch (err) {
      showToast(`No se pudo cargar el libro cuantitativo: ${err.message}`, 'err');
    }
  }

  function onDataLoaded() {
    const d = state.data;
    if (!d) return;

    // Seleccionar mes/día más reciente al primer cargado
    if (!state.selectedDate && d.dias && d.dias.length > 0) {
      const lastDay = d.dias[d.dias.length - 1].fecha;
      state.selectedDate = lastDay;
      const [y, m] = lastDay.split('-').map(Number);
      state.calYear = y;
      state.calMonth = m - 1;
    }

    renderHeader(d);
    renderKPIs(d);
    renderOpenPositions(d);
    renderStats(d);
    renderCharts(d);
    renderCalendar(d);
    renderDayDossier(d);
    renderDaysTable(d);
    renderAnalysisTables(d);
    populateSymbolFilter(d);
    renderLedger(d);
    renderAudit(d);
  }

  function renderHeader(d) {
    const c = d.cuenta;
    const a = d.auditoria;
    $('account-alias').textContent = c.alias || 'SUNDAY 4.0 • Cuenta Real';
    $('account-sub').textContent =
      `${c.etiqueta_broker} • Ancla ciclo: ${c.ancla_local.slice(0, 16).replace('T', ' ')} (-04:00) • Capital inicial: ${fmtUsd(c.capital_inicial_ciclo_usd)}`;

    const badgeVer = $('badge-verified');
    if (a.cuadre_verificado) {
      badgeVer.textContent = 'CUADRE MT5 VERIFICADO';
      badgeVer.className = 'badge badge-verified';
    } else {
      badgeVer.textContent = `DESCUADRE ${fmtUsd(a.diferencia_usd, true)}`;
      badgeVer.className = 'badge badge-warn';
    }

    const modeLabel = $('mode-label');
    if (state.isLocalApi) {
      modeLabel.textContent = 'EN VIVO LOCAL (MT5)';
      $('btn-publish').classList.remove('hidden');
      $('day-note-actions').classList.remove('hidden');
      $('day-note-input').readOnly = false;
      $('day-note-hint').textContent = 'Editable (guarda en SQLite local)';
    } else {
      modeLabel.textContent = 'WEB 24/7 (GITHUB PAGES)';
      $('btn-publish').classList.add('hidden');
      $('day-note-actions').classList.add('hidden');
      $('day-note-input').readOnly = true;
      $('day-note-hint').textContent = 'Sincronizado desde terminal local';
    }

    const blk = a.bloque || {};
    $('hash-short').textContent = `#${blk.bloque_n || 1} • ${(a.hash_datos || '').slice(0, 10)}`;
    $('hash-pill').title = `Bloque #${blk.bloque_n || 1}\nHash datos: ${a.hash_datos}\nSellado: ${blk.sellado_local || d.actualizado_local}`;
    $('footer-updated').textContent = `Última sincronización: ${d.actualizado_local}`;
  }

  function renderKPIs(d) {
    const c = d.cuenta;
    const m = d.metricas;

    $('kpi-base-cap').textContent = `Base ${fmtUsd(c.capital_inicial_ciclo_usd)}`;
    $('kpi-balance').textContent = fmtUsd(c.balance_usd);
    $('kpi-equity').textContent = `Equity ${fmtUsd(c.equity_usd)} • Flot. ${fmtUsd(c.flotante_manual_usd, true)}`;

    const twrEl = $('kpi-twr');
    twrEl.textContent = fmtPct(m.gain_twr_pct, true);
    twrEl.className = `kpi-value mono ${clsVal(m.gain_twr_pct)}`;
    $('kpi-abs-gain').textContent = `Abs ${fmtPct(m.gain_abs_pct, true)}`;
    $('kpi-period-pnl').textContent = `Hoy ${fmtUsd(c.pnl_hoy_usd, true)} • Mes ${fmtUsd(c.pnl_mes_usd, true)}`;

    const netEl = $('kpi-net-pnl');
    netEl.textContent = fmtUsd(m.net_pnl_usd, true);
    netEl.className = `kpi-value mono ${clsVal(m.net_pnl_usd)}`;
    $('kpi-exp').textContent = `Exp ${fmtUsd(m.expectancy_usd, true)}/tr`;
    $('kpi-gross').textContent = `Bruto +${fmtUsd(m.gross_profit_usd)} / -${fmtUsd(m.gross_loss_usd)}`;

    const pfEl = $('kpi-pf');
    pfEl.textContent = m.profit_factor >= 99 ? '∞' : m.profit_factor.toFixed(2);
    pfEl.className = `kpi-value mono ${m.profit_factor >= 1.5 ? 'pos' : (m.profit_factor < 1 ? 'neg' : 'neu')}`;
    $('kpi-payoff').textContent = `Payoff ${m.payoff_ratio >= 99 ? '∞' : m.payoff_ratio.toFixed(2) + 'x'}`;
    $('kpi-avg-wl').textContent = `AvgW ${fmtUsd(m.avg_win_usd)} • AvgL -${fmtUsd(m.avg_loss_usd)}`;

    $('kpi-wr').textContent = `${m.win_rate_pct.toFixed(2)}%`;
    const r = m.racha_actual || { tipo: 'NEUTRO', n: 0 };
    $('kpi-streak').textContent = r.n > 0 ? `Racha ${r.tipo === 'WIN' ? '+' : '-'}${r.n}` : 'Racha 0';
    $('kpi-wl-counts').textContent = `${m.n_trades} trades (${m.wins}W / ${m.losses}L / ${m.be}BE)`;

    const ddEl = $('kpi-dd');
    ddEl.textContent = `-${fmtUsd(m.max_dd_usd)}`;
    ddEl.className = `kpi-value mono ${m.max_dd_usd > 0 ? 'neg' : 'neu'}`;
    $('kpi-recovery').textContent = `Rec ${m.recovery_factor >= 99 ? '∞' : m.recovery_factor.toFixed(2)}`;
    $('kpi-dd-pct').textContent = `${m.max_dd_pct.toFixed(2)}% • Calmar ${m.calmar_ratio >= 99 ? '∞' : m.calmar_ratio.toFixed(2)}`;
  }

  function renderOpenPositions(d) {
    const list = d.posiciones_abiertas || [];
    $('open-count').textContent = String(list.length);
    const fl = Number(d.cuenta.flotante_manual_usd || 0);
    const flEl = $('open-floating');
    flEl.textContent = `Flotante manual: ${fmtUsd(fl, true)}`;
    flEl.className = `live-strip-meta mono ${clsVal(fl)}`;

    const body = $('open-positions-body');
    if (!list.length) {
      body.className = 'open-positions-empty';
      body.textContent = 'Sin posiciones manuales abiertas en este momento.';
      return;
    }

    body.className = 'open-grid';
    body.innerHTML = list.map((p) => `
      <div class="open-card">
        <div class="open-card-top">
          <div>
            <strong>${esc(p.symbol)}</strong>
            <span class="side-pill ${p.side === 'BUY' ? 'side-buy' : 'side-sell'}">${p.side}</span>
            <span class="mono" style="color:var(--text-dim)">${p.volume}</span>
          </div>
          <strong class="mono ${clsVal(p.profit_usd)}">${fmtUsd(p.profit_usd, true)}</strong>
        </div>
        <div class="mono" style="color:var(--text-dim);font-size:11px;">
          In: ${p.price_open} → Actual: ${p.price_current}
        </div>
        <div class="mono" style="color:var(--text-muted);font-size:10px;">
          SL: ${p.sl || '—'} • TP: ${p.tp || '—'} • ${esc(p.open_local)}
        </div>
      </div>
    `).join('');
  }

  function renderStatList(elId, rows) {
    $(elId).innerHTML = rows.map(([k, v, cls = '']) => `
      <div class="stat-row">
        <dt>${esc(k)}</dt>
        <dd class="${cls}">${esc(v)}</dd>
      </div>
    `).join('');
  }

  function renderStats(d) {
    const m = d.metricas;
    const c = d.cuenta;

    renderStatList('stats-rentabilidad', [
      ['Ganancia Compuesta (TWR)', fmtPct(m.gain_twr_pct, true), clsVal(m.gain_twr_pct)],
      ['Ganancia Absoluta', fmtPct(m.gain_abs_pct, true), clsVal(m.gain_abs_pct)],
      ['PnL Neto Realizado', fmtUsd(m.net_pnl_usd, true), clsVal(m.net_pnl_usd)],
      ['Ganancia Bruta / Pérdida Bruta', `+${fmtUsd(m.gross_profit_usd)} / -${fmtUsd(m.gross_loss_usd)}`],
      ['Profit Factor', m.profit_factor >= 99 ? '∞' : m.profit_factor.toFixed(2), m.profit_factor >= 1.5 ? 'pos' : ''],
      ['Expectancy (Esperanza/Trade)', fmtUsd(m.expectancy_usd, true), clsVal(m.expectancy_usd)],
      ['AHPR / GHPR', `${m.ahpr.toFixed(4)} / ${m.ghpr.toFixed(4)}`],
      ['Fricción (Swaps + Comisiones)', fmtUsd(m.friccion_total_usd, true), m.friccion_total_usd < 0 ? 'neg' : ''],
      ['Depósitos / Retiros Post-Ancla', `+${fmtUsd(m.depositos_post_usd)} / -${fmtUsd(m.retiros_post_usd)}`],
    ]);

    renderStatList('stats-riesgo', [
      ['Drawdown Máximo ($)', `-${fmtUsd(m.max_dd_usd)}`, m.max_dd_usd > 0 ? 'neg' : ''],
      ['Drawdown Máximo (%)', `-${m.max_dd_pct.toFixed(2)}%`, m.max_dd_pct > 0 ? 'neg' : ''],
      ['Ulcer Index', m.ulcer_index.toFixed(3)],
      ['Recovery Factor', m.recovery_factor >= 99 ? '∞' : m.recovery_factor.toFixed(2), 'cyan'],
      ['Calmar Ratio', m.calmar_ratio >= 99 ? '∞' : m.calmar_ratio.toFixed(2), 'cyan'],
      ['Sharpe Ratio (por trade)', m.sharpe_trade.toFixed(3), clsVal(m.sharpe_trade)],
      ['Sortino Ratio (por trade)', m.sortino_trade >= 99 ? '∞' : m.sortino_trade.toFixed(3), clsVal(m.sortino_trade)],
      ['Desviación Estándar ($)', fmtUsd(m.std_dev_usd)],
      ['Z-Score (Rachas Myfxbook)', m.z_score === null ? 'N < 4' : String(m.z_score)],
    ]);

    renderStatList('stats-precision', [
      ['Win Rate Global', `${m.win_rate_pct.toFixed(2)}% (${m.wins}/${m.n_trades})`, 'pos'],
      ['Longs (BUY)', `${m.longs.n} tr • ${m.longs.wr_pct}% • ${fmtUsd(m.longs.pnl_usd, true)}`, clsVal(m.longs.pnl_usd)],
      ['Shorts (SELL)', `${m.shorts.n} tr • ${m.shorts.wr_pct}% • ${fmtUsd(m.shorts.pnl_usd, true)}`, clsVal(m.shorts.pnl_usd)],
      ['Ganancia Media / Pérdida Media', `+${fmtUsd(m.avg_win_usd)} / -${fmtUsd(m.avg_loss_usd)}`],
      ['Ratio Payoff (AvgW / AvgL)', m.payoff_ratio >= 99 ? '∞' : `${m.payoff_ratio.toFixed(2)}x`, 'cyan'],
      ['Mejor / Peor Trade', `${fmtUsd(m.best_trade_usd, true)} / ${fmtUsd(m.worst_trade_usd, true)}`],
      ['Racha Máx. Ganadora', `${m.max_win_streak} (${fmtUsd(m.max_win_streak_usd, true)})`, 'pos'],
      ['Racha Máx. Perdedora', `${m.max_loss_streak} (${fmtUsd(m.max_loss_streak_usd, true)})`, m.max_loss_streak > 0 ? 'neg' : ''],
      ['PnL Excluyendo Top 3 Outliers', `${fmtUsd(m.pnl_ex_top3_usd, true)} (Top1: ${m.concentracion_top1_pct}%)`, clsVal(m.pnl_ex_top3_usd)],
    ]);

    renderStatList('stats-gestion', [
      ['Capital Inicial Ciclo', fmtUsd(c.capital_inicial_ciclo_usd)],
      ['Balance Actual Verificado', fmtUsd(c.balance_usd), 'pos'],
      ['Volumen Total Operado', `${m.total_lots.toFixed(3)} lotes`],
      ['Duración Media / Mediana', `${m.avg_dur_min} min / ${m.med_dur_min} min`],
      ['Duración Media Ganadoras', `${m.avg_dur_win_min} min`, 'pos'],
      ['Duración Media Perdedoras', `${m.avg_dur_loss_min} min`, 'neg'],
      ['Parciales Manuales Ejecutados', `${m.gestion_parciales_n} (${fmtUsd(m.gestion_parciales_usd, true)})`, 'cyan'],
      ['Tickets con TS FORMA_B_MANUAL', `${m.gestion_trailing_tickets_n} (${fmtUsd(m.gestion_trailing_usd, true)})`, 'cyan'],
      ['Apalancamiento / Divisa', `1:${c.leverage} • ${c.currency}`],
    ]);
  }

  function makeChart(id, config) {
    if (typeof Chart === 'undefined') return;
    if (state.charts[id]) state.charts[id].destroy();
    const ctx = $(id);
    if (!ctx) return;
    state.charts[id] = new Chart(ctx, config);
  }

  const CHART_BASE_OPTS = {
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { left: 10, right: 10, top: 6, bottom: 2 } },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: 'rgba(10, 16, 30, 0.95)',
        borderColor: 'rgba(56, 189, 248, 0.35)',
        borderWidth: 1,
        titleColor: '#e2e8f0',
        bodyColor: '#cbd5e1',
        padding: 10,
      },
    },
    scales: {
      x: {
        grid: { color: 'rgba(148, 163, 184, 0.06)' },
        ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 10 } },
      },
      y: {
        grid: { color: 'rgba(148, 163, 184, 0.08)' },
        ticks: { color: '#94a3b8', font: { family: 'JetBrains Mono', size: 10 } },
      },
    },
  };

  function renderEquityChart(d) {
    const pts = d.curva_trades || [];
    const labels = pts.map((p) => p.label);
    const mode = state.equityMode;

    if (mode === 'pnl') {
      const trPts = pts.slice(1);
      makeChart('chart-equity', {
        type: 'bar',
        data: {
          labels: trPts.map((p) => p.label),
          datasets: [{
            label: 'PnL Trade ($)',
            data: trPts.map((p) => p.pnl_usd),
            backgroundColor: trPts.map((p) => (p.pnl_usd >= 0 ? 'rgba(16,185,129,0.75)' : 'rgba(244,63,94,0.75)')),
            borderRadius: 6,
          }],
        },
        options: CHART_BASE_OPTS,
      });
      return;
    }

    const values = pts.map((p) => (mode === 'twr' ? p.gain_twr_pct : p.balance_usd));
    makeChart('chart-equity', {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: mode === 'twr' ? 'Crecimiento TWR (%)' : 'Balance ($)',
          data: values,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.14)',
          borderWidth: 2.5,
          pointRadius: 3.5,
          pointBackgroundColor: '#38bdf8',
          fill: true,
          tension: 0.25,
        }],
      },
      options: CHART_BASE_OPTS,
    });
  }

  function renderDDChart(d) {
    const pts = d.curva_trades || [];
    const isPct = state.ddMode === 'pct';
    makeChart('chart-dd', {
      type: 'line',
      data: {
        labels: pts.map((p) => p.label),
        datasets: [{
          label: isPct ? 'Drawdown (%)' : 'Drawdown ($)',
          data: pts.map((p) => (isPct ? p.dd_pct : p.dd_usd)),
          borderColor: '#f43f5e',
          backgroundColor: 'rgba(244, 63, 94, 0.18)',
          borderWidth: 2,
          pointRadius: 2.5,
          fill: true,
          tension: 0.2,
        }],
      },
      options: CHART_BASE_OPTS,
    });
  }

  function renderCharts(d) {
    renderEquityChart(d);
    renderDDChart(d);

    // Daily bar chart
    const dias = d.dias || [];
    makeChart('chart-daily', {
      type: 'bar',
      data: {
        labels: dias.map((x) => x.fecha),
        datasets: [{
          label: 'PnL Diario ($)',
          data: dias.map((x) => x.pnl_usd),
          backgroundColor: dias.map((x) => (x.pnl_usd >= 0 ? 'rgba(16,185,129,0.78)' : 'rgba(244,63,94,0.78)')),
          borderRadius: 6,
        }],
      },
      options: {
        ...CHART_BASE_OPTS,
        scales: {
          ...CHART_BASE_OPTS.scales,
          y: { ...CHART_BASE_OPTS.scales.y, beginAtZero: true },
        },
      },
    });

    // Symbols chart
    const syms = d.por_activo || [];
    makeChart('chart-symbols', {
      type: 'bar',
      data: {
        labels: syms.map((s) => s.symbol),
        datasets: [{
          label: 'PnL Neto ($)',
          data: syms.map((s) => s.net_pnl_usd),
          backgroundColor: syms.map((s) => (s.net_pnl_usd >= 0 ? 'rgba(56,189,248,0.78)' : 'rgba(244,63,94,0.78)')),
          borderRadius: 6,
        }],
      },
      options: { ...CHART_BASE_OPTS, indexAxis: 'y' },
    });

    // Hours chart
    const hrs = d.por_hora || [];
    makeChart('chart-hours', {
      type: 'bar',
      data: {
        labels: hrs.map((h) => h.hora),
        datasets: [{
          label: 'PnL ($)',
          data: hrs.map((h) => h.pnl_usd),
          backgroundColor: hrs.map((h) => (h.pnl_usd >= 0 ? 'rgba(16,185,129,0.78)' : 'rgba(244,63,94,0.78)')),
          borderRadius: 6,
        }],
      },
      options: CHART_BASE_OPTS,
    });

    // Duration scatter
    const tr = d.trades || [];
    const winPts = tr.filter((t) => t.net_pnl > 0).map((t) => ({ x: t.dur_min, y: t.net_pnl, label: `${t.symbol} #${t.seq_id}` }));
    const lossPts = tr.filter((t) => t.net_pnl <= 0).map((t) => ({ x: t.dur_min, y: t.net_pnl, label: `${t.symbol} #${t.seq_id}` }));
    makeChart('chart-duration', {
      type: 'scatter',
      data: {
        datasets: [
          { label: 'Ganadoras', data: winPts, backgroundColor: '#10b981', pointRadius: 6 },
          { label: 'Perdedoras', data: lossPts, backgroundColor: '#f43f5e', pointRadius: 6 },
        ],
      },
      options: {
        ...CHART_BASE_OPTS,
        plugins: {
          ...CHART_BASE_OPTS.plugins,
          legend: { display: true, labels: { color: '#cbd5e1', font: { size: 11 } } },
          tooltip: {
            ...CHART_BASE_OPTS.plugins.tooltip,
            callbacks: {
              label: (ctx) => {
                const raw = ctx.raw || {};
                return `${raw.label || ''}: ${raw.x} min → ${fmtUsd(raw.y, true)}`;
              },
            },
          },
        },
        scales: {
          x: { ...CHART_BASE_OPTS.scales.x, title: { display: true, text: 'Duración (min)', color: '#94a3b8' } },
          y: { ...CHART_BASE_OPTS.scales.y, title: { display: true, text: 'PnL Neto ($)', color: '#94a3b8' } },
        },
      },
    });
  }

  function renderCalendar(d) {
    const y = state.calYear;
    const m = state.calMonth;
    $('cal-month-label').textContent = `${MONTHS_ES[m]} ${y}`;

    const dayMap = new Map((d.dias || []).map((x) => [x.fecha, x]));
    const firstDay = new Date(y, m, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Lunes = 0
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    let html = '';
    for (let i = 0; i < startOffset; i++) html += `<div class="cal-cell empty"></div>`;
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const info = dayMap.get(iso);
      if (!info) {
        html += `<div class="cal-cell"><span class="cal-day-num">${day}</span></div>`;
      } else {
        const cls = info.pnl_usd >= 0 ? 'day-pos' : 'day-neg';
        const sel = state.selectedDate === iso ? 'selected' : '';
        html += `
          <div class="cal-cell has-trades ${cls} ${sel}" data-date="${iso}">
            <span class="cal-day-num">${day}</span>
            <span class="cal-pnl ${clsVal(info.pnl_usd)}">${fmtUsd(info.pnl_usd, true)}</span>
            <span class="cal-meta mono">${info.n_trades}tr • ${fmtPct(info.roi_pct, true)}</span>
          </div>`;
      }
    }
    const grid = $('cal-grid');
    grid.innerHTML = html;
    grid.querySelectorAll('.cal-cell.has-trades').forEach((cell) => {
      cell.addEventListener('click', () => {
        state.selectedDate = cell.dataset.date;
        renderCalendar(state.data);
        renderDayDossier(state.data);
      });
    });
  }

  function renderDayDossier(d) {
    const fecha = state.selectedDate;
    const dayObj = (d.dias || []).find((x) => x.fecha === fecha);
    if (!dayObj) {
      $('dossier-title').textContent = 'Expediente Diario';
      $('dossier-kpis').innerHTML = '';
      $('dossier-trades-body').innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted)">Sin operaciones en la fecha seleccionada.</td></tr>';
      return;
    }

    $('dossier-title').textContent = `Expediente del Día • ${dayObj.fecha}`;
    $('dossier-sub').textContent = `Balance ${fmtUsd(dayObj.balance_inicio_usd)} → ${fmtUsd(dayObj.balance_fin_usd)} • Parciales: ${dayObj.parciales_n} • Trailing FORMA_B: ${dayObj.trailing_n}`;
    $('dossier-hash').textContent = `HASH DIA: ${dayObj.hash_dia}`;

    $('dossier-kpis').innerHTML = `
      <div class="mini-kpi"><span>PnL Neto</span><strong class="${clsVal(dayObj.pnl_usd)}">${fmtUsd(dayObj.pnl_usd, true)}</strong></div>
      <div class="mini-kpi"><span>ROI Día</span><strong class="${clsVal(dayObj.roi_pct)}">${fmtPct(dayObj.roi_pct, true)}</strong></div>
      <div class="mini-kpi"><span>Trades (W/L)</span><strong>${dayObj.n_trades} (${dayObj.wins}/${dayObj.losses})</strong></div>
      <div class="mini-kpi"><span>Win Rate</span><strong>${dayObj.win_rate_pct.toFixed(1)}%</strong></div>
      <div class="mini-kpi"><span>Profit Factor</span><strong>${dayObj.profit_factor >= 99 ? '∞' : dayObj.profit_factor.toFixed(2)}</strong></div>
      <div class="mini-kpi"><span>Max DD Día</span><strong class="${dayObj.max_dd_usd > 0 ? 'neg' : ''}">-${fmtUsd(dayObj.max_dd_usd)}</strong></div>
    `;

    $('day-note-input').value = dayObj.nota || '';
    $('day-note-tag').value = dayObj.etiqueta_nota || '';

    const dayTrades = (d.trades || []).filter((t) => t.fecha_cierre === fecha);
    $('dossier-trades-body').innerHTML = dayTrades.map((t) => `
      <tr>
        <td class="mono">#${t.seq_id}</td>
        <td class="mono">${t.close_local.slice(11)}</td>
        <td><strong>${esc(t.symbol)}</strong></td>
        <td><span class="side-pill ${t.side === 'BUY' ? 'side-buy' : 'side-sell'}">${t.side}</span></td>
        <td class="mono">${t.vol_in}</td>
        <td class="mono">${t.price_in} → ${t.price_out}</td>
        <td class="mono">${t.dur_min}m</td>
        <td>${renderTags(t)}</td>
        <td class="num ${clsVal(t.net_pnl)}"><strong>${fmtUsd(t.net_pnl, true)}</strong></td>
      </tr>
    `).join('');
  }

  function renderDaysTable(d) {
    const dias = [...(d.dias || [])].reverse();
    $('days-count-tag').textContent = `${dias.length} días`;
    $('days-table-body').innerHTML = dias.map((x) => `
      <tr class="clickable-row" data-date="${x.fecha}">
        <td class="mono"><strong>${x.fecha}</strong></td>
        <td class="num">${fmtUsd(x.balance_inicio_usd)}</td>
        <td class="num">${fmtUsd(x.balance_fin_usd)}</td>
        <td class="num">${x.n_trades}</td>
        <td class="num">${x.wins} / ${x.losses}</td>
        <td class="num">${x.win_rate_pct.toFixed(1)}%</td>
        <td class="num">${x.profit_factor >= 99 ? '∞' : x.profit_factor.toFixed(2)}</td>
        <td class="num neg">-${fmtUsd(x.max_dd_usd)}</td>
        <td class="num ${clsVal(x.roi_pct)}">${fmtPct(x.roi_pct, true)}</td>
        <td class="num ${clsVal(x.pnl_usd)}"><strong>${fmtUsd(x.pnl_usd, true)}</strong></td>
      </tr>
    `).join('');

    $('days-table-body').querySelectorAll('tr').forEach((tr) => {
      tr.addEventListener('click', () => {
        state.selectedDate = tr.dataset.date;
        const [y, m] = tr.dataset.date.split('-').map(Number);
        state.calYear = y;
        state.calMonth = m - 1;
        renderCalendar(state.data);
        renderDayDossier(state.data);
        $('day-dossier').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
  }

  function renderAnalysisTables(d) {
    $('sessions-table-body').innerHTML = (d.por_sesion || []).map((s) => `
      <tr>
        <td><strong>${esc(s.sesion)}</strong></td>
        <td class="num">${s.n_trades}</td>
        <td class="num">${s.wins}</td>
        <td class="num">${s.wr_pct}%</td>
        <td class="num ${clsVal(s.pnl_usd)}"><strong>${fmtUsd(s.pnl_usd, true)}</strong></td>
      </tr>
    `).join('') || '<tr><td colspan="5">Sin datos</td></tr>';

    $('dow-table-body').innerHTML = (d.por_dia_semana || []).map((w) => `
      <tr>
        <td><strong>${esc(w.dia)}</strong></td>
        <td class="num">${w.n_trades}</td>
        <td class="num">${w.wins}</td>
        <td class="num">${w.wr_pct}%</td>
        <td class="num ${clsVal(w.pnl_usd)}"><strong>${fmtUsd(w.pnl_usd, true)}</strong></td>
      </tr>
    `).join('') || '<tr><td colspan="5">Sin datos</td></tr>';

    $('symbols-table-body').innerHTML = (d.por_activo || []).map((s) => `
      <tr>
        <td><strong>${esc(s.symbol)}</strong></td>
        <td class="num">${s.n_trades}</td>
        <td class="num">${s.wins} / ${s.losses}</td>
        <td class="num">${s.wr_pct.toFixed(1)}%</td>
        <td class="num">${s.longs_n} / ${s.shorts_n}</td>
        <td class="num">${s.lots.toFixed(3)}</td>
        <td class="num pos">+${fmtUsd(s.gross_profit_usd)}</td>
        <td class="num neg">-${fmtUsd(s.gross_loss_usd)}</td>
        <td class="num">${fmtUsd(s.swap_usd, true)}</td>
        <td class="num">${s.profit_factor >= 99 ? '∞' : s.profit_factor.toFixed(2)}</td>
        <td class="num">${s.payoff_ratio >= 99 ? '∞' : s.payoff_ratio.toFixed(2) + 'x'}</td>
        <td class="num ${clsVal(s.expectancy_usd)}">${fmtUsd(s.expectancy_usd, true)}</td>
        <td class="num">${s.avg_dur_min}m</td>
        <td class="num ${clsVal(s.net_pnl_usd)}"><strong>${fmtUsd(s.net_pnl_usd, true)}</strong></td>
      </tr>
    `).join('') || '<tr><td colspan="14">Sin activos</td></tr>';
  }

  function renderTags(t) {
    let out = '';
    if (t.parciales_n > 0) out += `<span class="tag-pill tag-partial">Parcial ×${t.parciales_n}</span>`;
    if (t.ts_activado) out += `<span class="tag-pill tag-ts">TS +${t.ts_avance_max_r}R</span>`;
    out += `<span class="tag-pill">${esc(t.etiqueta_cierre)}</span>`;
    return out;
  }

  function populateSymbolFilter(d) {
    const sel = $('f-symbol');
    const cur = sel.value;
    const syms = [...new Set((d.trades || []).map((t) => t.symbol))].sort();
    sel.innerHTML = `<option value="">Todos los activos (${syms.length})</option>` +
      syms.map((s) => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    sel.value = cur;
  }

  function getFilteredTrades(d) {
    const sym = $('f-symbol').value;
    const side = $('f-side').value;
    const res = $('f-result').value;
    const dt = $('f-date').value.trim();
    return (d.trades || []).filter((t) => {
      if (sym && t.symbol !== sym) return false;
      if (side && t.side !== side) return false;
      if (res && t.resultado !== res) return false;
      if (dt && !t.fecha_cierre.includes(dt) && !t.fecha_apertura.includes(dt)) return false;
      return true;
    });
  }

  function renderLedger(d) {
    const trades = getFilteredTrades(d);
    const body = $('ledger-body');
    if (!trades.length) {
      body.innerHTML = '<tr><td colspan="13" style="text-align:center;color:var(--text-muted)">No hay operaciones con los filtros seleccionados.</td></tr>';
      return;
    }

    body.innerHTML = trades.map((t) => {
      const expanded = state.expandedTrades.has(t.trade_key);
      let html = `
        <tr class="clickable-row" data-key="${esc(t.trade_key)}">
          <td class="mono">#${t.seq_id}</td>
          <td class="mono" style="color:var(--text-dim)">${esc(t.trade_id)}</td>
          <td class="mono">${t.open_local.slice(5, 16)} → ${t.close_local.slice(11, 16)}</td>
          <td><strong>${esc(t.symbol)}</strong></td>
          <td><span class="side-pill ${t.side === 'BUY' ? 'side-buy' : 'side-sell'}">${t.side}</span></td>
          <td class="num">${t.vol_in}</td>
          <td class="num">${t.price_in}</td>
          <td class="num">${t.price_out}</td>
          <td class="num">${t.dur_min}m</td>
          <td>${renderTags(t)}</td>
          <td class="num ${clsVal(t.retorno_trade_pct)}">${fmtPct(t.retorno_trade_pct, true)}</td>
          <td class="num ${clsVal(t.net_pnl)}"><strong>${fmtUsd(t.net_pnl, true)}</strong></td>
          <td class="num">${fmtUsd(t.balance_despues_usd)}</td>
        </tr>`;

      if (expanded) {
        const exitsHtml = (t.salidas || []).map((s) => `
          <div class="detail-item mono">
            <span>${s.es_parcial ? 'PARCIAL' : 'FINAL'} (${s.origen}) ${s.hora_local.slice(11)} • ${s.volumen} @ ${s.precio}</span>
            <strong class="${clsVal(s.pnl_usd)}">${fmtUsd(s.pnl_usd, true)}</strong>
          </div>
        `).join('');

        const tsHtml = (t.ts_eventos || []).length
          ? t.ts_eventos.map((e) => `
            <div class="detail-item mono">
              <span>${e.fecha_local.slice(11)} • ${esc(e.evento)} (F${e.fase})</span>
              <span class="cyan">SL ${e.sl_anterior} → ${e.sl_nuevo} (+${e.avance_r}R)</span>
            </div>`).join('')
          : '<div style="color:var(--text-muted)">Sin activación de Trailing Stop FORMA_B en este ticket.</div>';

        html += `
          <tr class="detail-row">
            <td colspan="13">
              <div class="detail-grid">
                <div class="detail-card">
                  <h4>Desglose de Salidas &amp; Parciales</h4>
                  ${exitsHtml}
                  <div class="detail-item mono" style="margin-top:6px;">
                    <span>Delta precio / Sesión</span>
                    <span>${t.delta_precio} • ${esc(t.sesion)}</span>
                  </div>
                </div>
                <div class="detail-card">
                  <h4>Eventos Guardián Trailing FORMA_B_MANUAL</h4>
                  ${tsHtml}
                </div>
                <div class="detail-card">
                  <h4>Nota Técnica del Trade</h4>
                  <textarea class="trade-note-ta" data-key="${esc(t.trade_key)}" rows="3" style="width:100%" ${state.isLocalApi ? '' : 'readonly'} placeholder="Setup, confluencia, gestión emocional...">${esc(t.nota || '')}</textarea>
                  ${state.isLocalApi ? `<button class="btn btn-primary btn-sm btn-save-trade-note" data-key="${esc(t.trade_key)}" style="margin-top:6px;">Guardar Nota</button>` : ''}
                </div>
              </div>
            </td>
          </tr>`;
      }
      return html;
    }).join('');

    body.querySelectorAll('tr.clickable-row').forEach((tr) => {
      tr.addEventListener('click', () => {
        const k = tr.dataset.key;
        if (state.expandedTrades.has(k)) state.expandedTrades.delete(k);
        else state.expandedTrades.add(k);
        renderLedger(state.data);
      });
    });

    body.querySelectorAll('.btn-save-trade-note').forEach((btn) => {
      btn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const key = btn.dataset.key;
        const ta = body.querySelector(`.trade-note-ta[data-key="${key}"]`);
        await saveNote(key, 'TRADE', ta ? ta.value : '', '');
      });
    });
  }

  function renderAudit(d) {
    const a = d.auditoria;
    const c = d.cuenta;
    const m = d.metricas;

    $('audit-badge').textContent = a.cuadre_verificado ? 'CUADRE EXACTO ($0.00)' : `DIF ${fmtUsd(a.diferencia_usd, true)}`;
    $('audit-badge').className = `badge ${a.cuadre_verificado ? 'badge-verified' : 'badge-warn'}`;

    renderStatList('audit-reconciliation', [
      ['Capital Inicial del Ciclo', fmtUsd(c.capital_inicial_ciclo_usd)],
      ['Depósitos / Retiros Post-Ancla', `+${fmtUsd(m.depositos_post_usd)} / -${fmtUsd(m.retiros_post_usd)}`],
      ['PnL Neto Manual Reconstruido', fmtUsd(m.net_pnl_usd, true), clsVal(m.net_pnl_usd)],
      ['Trades de Bots Excluidos', `${a.n_trades_bot_excluidos} (${fmtUsd(a.pnl_bot_excluido_usd, true)})`],
      ['Balance Reconstruido', fmtUsd(a.balance_reconstruido_usd)],
      ['Balance Real MT5', fmtUsd(a.balance_mt5_usd), 'pos'],
      ['Diferencia de Conciliación', fmtUsd(a.diferencia_usd, true), a.cuadre_verificado ? 'pos' : 'neg'],
      ['Privacidad Modo Anónimo', c.modo_anonimo ? 'ACTIVO (Login/Nombre ocultos)' : 'DESACTIVADO', 'cyan'],
      ['Bloque Actual SHA-256', `#${(a.bloque || {}).bloque_n || 1} • ${(a.hash_datos || '').slice(0, 18)}...`, 'cyan'],
    ]);

    $('chain-body').innerHTML = (a.cadena_bloques || []).map((b) => `
      <tr>
        <td class="mono"><strong>#${b.id}</strong></td>
        <td class="mono">${esc(b.fecha_local)}</td>
        <td class="num">${b.n_trades}</td>
        <td class="num">${fmtUsd(b.balance_usd)}</td>
        <td class="num ${clsVal(b.pnl_neto_usd)}">${fmtUsd(b.pnl_neto_usd, true)}</td>
        <td class="mono" style="color:var(--cyan)" title="${esc(b.hash_snapshot)}">${esc(String(b.hash_snapshot).slice(0, 22))}…</td>
      </tr>
    `).join('') || '<tr><td colspan="6">Sin bloques registrados</td></tr>';
  }

  async function saveNote(clave, tipo, texto, etiqueta) {
    if (!state.isLocalApi) return;
    try {
      const res = await fetch('/api/nota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clave, tipo, texto, etiqueta }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast('Nota guardada en SQLite local. Pulsa "Publicar Web" para subirla a GitHub Pages.', 'ok');
      await loadSnapshot(true);
    } catch (err) {
      showToast(`Error guardando nota: ${err.message}`, 'err');
    }
  }

  async function publishToPages() {
    if (!state.isLocalApi) return;
    const btn = $('btn-publish');
    btn.disabled = true;
    btn.textContent = '⏳ Publicando...';
    try {
      const res = await fetch('/api/publish', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Fallo publicación');
      showToast(`Publicado en GitHub Pages: ${data.mensaje || 'OK'}`, 'ok');
    } catch (err) {
      showToast(`Error publicando: ${err.message}`, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = '⬆ Publicar Web';
    }
  }

  function exportCSV() {
    if (!state.data) return;
    const rows = getFilteredTrades(state.data);
    const header = ['Seq', 'ID', 'Apertura', 'Cierre', 'Activo', 'Lado', 'Vol', 'Entrada', 'Salida', 'DurMin', 'Bruto', 'Swap', 'Comision', 'PnLNeto', 'CierreTipo', 'BalanceDespues'];
    const lines = [header.join(',')];
    rows.forEach((t) => {
      lines.push([
        t.seq_id, t.trade_id, `"${t.open_local}"`, `"${t.close_local}"`, `"${t.symbol}"`,
        t.side, t.vol_in, t.price_in, t.price_out, t.dur_min, t.gross_profit, t.swap,
        t.commission, t.net_pnl, t.etiqueta_cierre, t.balance_despues_usd
      ].join(','));
    });
    downloadFile(`libro_manual_sunday4_${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv');
  }

  function exportJSON() {
    if (!state.data) return;
    downloadFile(`libro_manual_snapshot_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state.data, null, 2), 'application/json');
  }

  function downloadFile(name, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function bindEvents() {
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        $(`tab-${btn.dataset.tab}`).classList.add('active');
        if (state.data) setTimeout(() => Object.values(state.charts).forEach((c) => c && c.resize()), 40);
      });
    });

    $('equity-mode-group').querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('equity-mode-group').querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.equityMode = btn.dataset.mode;
        if (state.data) renderEquityChart(state.data);
      });
    });

    $('dd-mode-group').querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('dd-mode-group').querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.ddMode = btn.dataset.dd;
        if (state.data) renderDDChart(state.data);
      });
    });

    $('cal-prev').addEventListener('click', () => {
      state.calMonth -= 1;
      if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
      if (state.data) renderCalendar(state.data);
    });
    $('cal-next').addEventListener('click', () => {
      state.calMonth += 1;
      if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
      if (state.data) renderCalendar(state.data);
    });

    ['f-symbol', 'f-side', 'f-result', 'f-date'].forEach((id) => {
      $(id).addEventListener('input', () => state.data && renderLedger(state.data));
      $(id).addEventListener('change', () => state.data && renderLedger(state.data));
    });

    $('btn-refresh').addEventListener('click', () => loadSnapshot(true));
    $('btn-publish').addEventListener('click', publishToPages);
    $('btn-export-csv').addEventListener('click', exportCSV);
    $('btn-export-json').addEventListener('click', exportJSON);
    $('btn-save-day-note').addEventListener('click', () => {
      if (!state.selectedDate) return;
      saveNote(`DIA:${state.selectedDate}`, 'DIA', $('day-note-input').value, $('day-note-tag').value);
    });

    // Auto-refresco cada 15s si estamos en modo local en vivo
    setInterval(() => {
      if (state.isLocalApi && !document.hidden) loadSnapshot(false);
    }, 15000);
  }

  window.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadSnapshot(false);
  });
})();
