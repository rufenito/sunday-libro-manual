/* SUNDAY 4.0 exp • Libro Cuantitativo Cuenta Real (Manual + Bot) DApp */
(() => {
  'use strict';

  const state = {
    data: null,
    isLocalApi: false,
    equityMode: 'twr',
    ddMode: 'pct',
    calYear: 2026,
    calMonth: 11,
    botCalYear: 2026,
    botCalMonth: 11,
    selectedDate: null,
    expandedTrades: new Set(),
    charts: {},
    pulitzerOpen: false,
    croCollapsed: false,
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
    const bust = `?t=${Date.now()}`;
    try {
      const url = force ? `/api/snapshot${bust}&refresh=1` : `/api/snapshot${bust}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
        state.isLocalApi = true;
        state.data = await res.json();
        onDataLoaded();
        return;
      }
    } catch (_) {
      // Fallback a estático (GitHub Pages)
    }

    try {
      const resStatic = await fetch(`data/libro_manual.json${bust}`, { cache: 'no-store' });
      if (!resStatic.ok) throw new Error(`HTTP ${resStatic.status}`);
      state.isLocalApi = false;
      state.data = await resStatic.json();
      onDataLoaded();
    } catch (err) {
      showToast(`No se pudo cargar el libro cuantitativo: ${err.message}`, 'err');
    }
  }

  function onDataLoaded() {
    const d = state.data;
    if (!d) return;

    if (!state.selectedDate && d.dias && d.dias.length > 0) {
      const lastDay = d.dias[d.dias.length - 1].fecha;
      state.selectedDate = lastDay;
      const [y, m] = lastDay.split('-').map(Number);
      state.calYear = y;
      state.calMonth = m - 1;
      state.botCalYear = y;
      state.botCalMonth = m - 1;
    }

    renderHeader(d);
    renderKPIs(d);
    renderOpenPositions(d);
    renderPulitzerSuite(d);
    renderCroCopilot(d);
    renderStats(d);
    renderCharts(d);
    renderCalendar(d);
    renderDayDossier(d);
    renderDaysTable(d);
    renderBotSection(d);
    renderAnalysisTables(d);
    populateSymbolFilter(d);
    renderLedger(d);
    renderAudit(d);
  }

  function renderHeader(d) {
    const c = d.cuenta;
    const a = d.auditoria;
    const suite = d.suite || {};
    $('account-alias').textContent = c.alias || 'AQUARIUS PROFX • Cuenta Real';
    if ($('badge-edition')) {
      $('badge-edition').textContent = suite.edicion || 'PROFX';
    }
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
      modeLabel.textContent = 'WEB 24/7 • SYNC 2H';
      $('btn-publish').classList.add('hidden');
      $('day-note-actions').classList.add('hidden');
      $('day-note-input').readOnly = true;
      $('day-note-hint').textContent = 'Sincronizado automáticamente cada 2 horas';
    }

    const blk = a.bloque || {};
    $('hash-short').textContent = `#${blk.bloque_n || 1} • ${(a.hash_datos || '').slice(0, 10)}`;
    $('hash-pill').title = `Bloque #${blk.bloque_n || 1}\nHash datos: ${a.hash_datos}\nSellado: ${blk.sellado_local || d.actualizado_local}`;
    $('footer-updated').textContent = `Última sincronización: ${d.actualizado_local}`;
  }

  function renderKPIs(d) {
    const c = d.cuenta;
    const m = d.metricas;
    const mt = d.metricas_total || m;
    const mb = (d.bot && d.bot.metricas) ? d.bot.metricas : { net_pnl_usd: 0, n_trades: 0 };

    $('kpi-base-cap').textContent = `Base ${fmtUsd(c.capital_inicial_ciclo_usd)}`;
    $('kpi-balance').textContent = fmtUsd(c.balance_usd);
    $('kpi-equity').textContent = `Equity ${fmtUsd(c.equity_usd)} • Flot. ${fmtUsd(c.flotante_total_usd ?? c.flotante_manual_usd, true)}`;

    const twrEl = $('kpi-twr');
    twrEl.textContent = fmtPct(mt.gain_twr_pct, true);
    twrEl.className = `kpi-value mono ${clsVal(mt.gain_twr_pct)}`;
    $('kpi-abs-gain').textContent = `Abs ${fmtPct(mt.gain_abs_pct, true)}`;
    $('kpi-period-pnl').textContent = `Hoy ${fmtUsd(c.pnl_hoy_total_usd ?? c.pnl_hoy_usd, true)} • Mes ${fmtUsd((c.pnl_mes_usd || 0) + (c.pnl_mes_bot_usd || 0), true)}`;

    const netEl = $('kpi-net-pnl');
    netEl.textContent = fmtUsd(mt.net_pnl_usd, true);
    netEl.className = `kpi-value mono ${clsVal(mt.net_pnl_usd)}`;
    $('kpi-exp').textContent = `Exp ${fmtUsd(m.expectancy_usd, true)}/tr`;
    $('kpi-gross').textContent = `Manual ${fmtUsd(m.net_pnl_usd, true)} (${m.n_trades}) • Bot ${fmtUsd(mb.net_pnl_usd, true)} (${mb.n_trades})`;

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
    ddEl.textContent = `-${fmtUsd(mt.max_dd_usd)}`;
    ddEl.className = `kpi-value mono ${mt.max_dd_usd > 0 ? 'neg' : 'neu'}`;
    $('kpi-recovery').textContent = `Rec ${mt.recovery_factor >= 99 ? '∞' : mt.recovery_factor.toFixed(2)}`;
    $('kpi-dd-pct').textContent = `${mt.max_dd_pct.toFixed(2)}% • Calmar ${mt.calmar_ratio >= 99 ? '∞' : mt.calmar_ratio.toFixed(2)}`;
  }

  function renderOpenPositions(d) {
    const manOpen = d.posiciones_abiertas || [];
    const botOpen = (d.bot && d.bot.posiciones_abiertas) ? d.bot.posiciones_abiertas : [];
    const botLim = (d.bot && d.bot.ordenes_pendientes) ? d.bot.ordenes_pendientes : [];
    const allOpen = [...manOpen, ...botOpen];

    $('open-count').textContent = `Manual ${manOpen.length}`;
    $('open-bot-count').textContent = `Bot ${botOpen.length}`;
    $('limit-bot-count').textContent = `Limit Bot ${botLim.length}`;

    const flMan = Number(d.cuenta.flotante_manual_usd || 0);
    const flBot = Number(d.cuenta.flotante_bot_usd || 0);
    const flEl = $('open-floating');
    flEl.textContent = `Flotante Manual: ${fmtUsd(flMan, true)} • Bot: ${fmtUsd(flBot, true)}`;
    flEl.className = `live-strip-meta mono ${clsVal(flMan + flBot)}`;

    const body = $('open-positions-body');
    if (!allOpen.length && !botLim.length) {
      body.className = 'open-positions-empty';
      body.textContent = 'Sin posiciones abiertas ni órdenes Limit activas en este momento.';
      return;
    }

    body.className = 'open-grid';
    const cardsOpen = allOpen.map((p) => `
      <div class="open-card">
        <div class="open-card-top">
          <div>
            <span class="origin-pill ${p.origen === 'BOT' ? 'origin-bot' : 'origin-manual'}">${p.origen || 'MANUAL'}</span>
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
    `);

    const cardsLim = botLim.map((o) => `
      <div class="open-card" style="border-color:rgba(245,158,11,0.35)">
        <div class="open-card-top">
          <div>
            <span class="origin-pill origin-bot">BOT LIMIT</span>
            <strong>${esc(o.symbol)}</strong>
            <span class="side-pill ${o.type.includes('BUY') ? 'side-buy' : 'side-sell'}">${esc(o.type)}</span>
          </div>
          <span class="mono" style="color:var(--amber);font-size:11px;">${o.volume} lotes</span>
        </div>
        <div class="mono" style="color:var(--text-dim);font-size:11px;">
          Entrada: ${o.price_open} • ${esc(o.timeframe)} ${esc(o.estrategia)}
        </div>
        <div class="mono" style="color:var(--text-muted);font-size:10px;">
          SL: ${o.sl || '—'} • TP: ${o.tp || '—'} • ${esc(o.creada_local)}
        </div>
      </div>
    `);

    body.innerHTML = [...cardsOpen, ...cardsLim].join('');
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
      ['PnL Neto Manual', fmtUsd(m.net_pnl_usd, true), clsVal(m.net_pnl_usd)],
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
      ['Win Rate Manual', `${m.win_rate_pct.toFixed(2)}% (${m.wins}/${m.n_trades})`, 'pos'],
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
    const pts = d.curva_total || d.curva_trades || [];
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
        options: {
          ...CHART_BASE_OPTS,
          scales: { ...CHART_BASE_OPTS.scales, y: { ...CHART_BASE_OPTS.scales.y, beginAtZero: true } },
        },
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
    const pts = d.curva_total || d.curva_trades || [];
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

    // Daily comparative bar chart (Manual vs Bot)
    const dias = d.dias || [];
    makeChart('chart-daily', {
      type: 'bar',
      data: {
        labels: dias.map((x) => x.fecha),
        datasets: [
          {
            label: 'Manual ($)',
            data: dias.map((x) => x.pnl_manual_usd ?? x.pnl_usd),
            backgroundColor: dias.map((x) => ((x.pnl_manual_usd ?? x.pnl_usd) >= 0 ? 'rgba(16,185,129,0.85)' : 'rgba(244,63,94,0.85)')),
            borderRadius: 6,
            maxBarThickness: 44,
          },
          {
            label: 'Bot SUNDAY 4.0 ($)',
            data: dias.map((x) => x.pnl_bot_usd ?? 0),
            backgroundColor: dias.map((x) => ((x.pnl_bot_usd ?? 0) >= 0 ? 'rgba(56,189,248,0.85)' : 'rgba(245,158,11,0.85)')),
            borderRadius: 6,
            maxBarThickness: 44,
          },
        ],
      },
      options: {
        ...CHART_BASE_OPTS,
        plugins: {
          ...CHART_BASE_OPTS.plugins,
          legend: { display: true, labels: { color: '#cbd5e1', font: { size: 11 } } },
        },
        scales: {
          x: { ...CHART_BASE_OPTS.scales.x, offset: true },
          y: { ...CHART_BASE_OPTS.scales.y, beginAtZero: true },
        },
      },
    });

    // Symbols chart (Manual)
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
      options: {
        ...CHART_BASE_OPTS,
        scales: { ...CHART_BASE_OPTS.scales, y: { ...CHART_BASE_OPTS.scales.y, beginAtZero: true } },
      },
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
    const startOffset = (firstDay.getDay() + 6) % 7;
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
        const pMan = info.pnl_manual_usd ?? info.pnl_usd;
        const pBot = info.pnl_bot_usd ?? 0;
        const nMan = info.n_trades_manual ?? info.n_trades;
        const nBot = info.n_trades_bot ?? 0;
        html += `
          <div class="cal-cell has-trades ${cls} ${sel}" data-date="${iso}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span class="cal-day-num">${day}</span>
              <span class="cal-meta mono">${fmtPct(info.roi_pct, true)}</span>
            </div>
            <span class="cal-pnl ${clsVal(info.pnl_usd)}">${fmtUsd(info.pnl_usd, true)}</span>
            <div class="cal-split">
              <div class="cal-split-row"><span style="color:var(--text-muted)">M(${nMan})</span><span class="${clsVal(pMan)}">${fmtUsd(pMan, true)}</span></div>
              <div class="cal-split-row"><span style="color:var(--text-muted)">B(${nBot})</span><span class="${pBot === 0 ? 'cyan' : clsVal(pBot)}">${fmtUsd(pBot, true)}</span></div>
            </div>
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
      $('dossier-trades-body').innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--text-muted)">Sin operaciones en la fecha seleccionada.</td></tr>';
      return;
    }

    const pMan = dayObj.pnl_manual_usd ?? dayObj.pnl_usd;
    const pBot = dayObj.pnl_bot_usd ?? 0;
    const nMan = dayObj.n_trades_manual ?? dayObj.n_trades;
    const nBot = dayObj.n_trades_bot ?? 0;

    $('dossier-title').textContent = `Expediente del Día • ${dayObj.fecha}`;
    $('dossier-sub').textContent =
      `Balance ${fmtUsd(dayObj.balance_inicio_usd)} → ${fmtUsd(dayObj.balance_fin_usd)} • Parciales Man: ${dayObj.parciales_n} • Trailing FORMA_B: ${dayObj.trailing_n}`;
    $('dossier-hash').textContent = `HASH DIA: ${dayObj.hash_dia}`;

    $('dossier-kpis').innerHTML = `
      <div class="mini-kpi"><span>Total Día</span><strong class="${clsVal(dayObj.pnl_usd)}">${fmtUsd(dayObj.pnl_usd, true)}</strong></div>
      <div class="mini-kpi"><span>Manual (${nMan} tr)</span><strong class="${clsVal(pMan)}">${fmtUsd(pMan, true)}</strong></div>
      <div class="mini-kpi"><span>Bot (${nBot} tr)</span><strong class="${pBot === 0 ? 'cyan' : clsVal(pBot)}">${fmtUsd(pBot, true)}</strong></div>
      <div class="mini-kpi"><span>ROI Día</span><strong class="${clsVal(dayObj.roi_pct)}">${fmtPct(dayObj.roi_pct, true)}</strong></div>
      <div class="mini-kpi"><span>Win Rate</span><strong>${dayObj.win_rate_pct.toFixed(1)}% (${dayObj.wins}/${dayObj.losses})</strong></div>
      <div class="mini-kpi"><span>Max DD Día</span><strong class="${dayObj.max_dd_usd > 0 ? 'neg' : ''}">-${fmtUsd(dayObj.max_dd_usd)}</strong></div>
    `;

    $('day-note-input').value = dayObj.nota || '';
    $('day-note-tag').value = dayObj.etiqueta_nota || '';

    const manDay = (d.trades || []).filter((t) => t.fecha_cierre === fecha);
    const botDay = ((d.bot && d.bot.trades) || []).filter((t) => t.fecha_cierre === fecha);
    const allDay = [...manDay, ...botDay].sort((a, b) => b.t_close - a.t_close);

    $('dossier-trades-body').innerHTML = allDay.map((t) => `
      <tr>
        <td><span class="origin-pill ${t.origen === 'BOT' ? 'origin-bot' : 'origin-manual'}">${t.origen || 'MANUAL'}</span></td>
        <td class="mono">#${t.seq_id}</td>
        <td class="mono">${t.close_local.slice(11)}</td>
        <td><strong>${esc(t.symbol)}</strong></td>
        <td><span class="side-pill ${t.side === 'BUY' ? 'side-buy' : 'side-sell'}">${t.side}</span></td>
        <td class="mono">${t.vol_in}</td>
        <td class="mono">${t.price_in} → ${t.price_out}</td>
        <td class="mono">${t.dur_min}m</td>
        <td>${t.origen === 'BOT' ? `<span class="tag-pill tag-ts">${esc(t.timeframe)} ${esc(t.estrategia)}</span>` : renderTags(t)}</td>
        <td class="num ${clsVal(t.net_pnl)}"><strong>${fmtUsd(t.net_pnl, true)}</strong></td>
      </tr>
    `).join('');
  }

  function renderDaysTable(d) {
    const dias = [...(d.dias || [])].reverse();
    $('days-count-tag').textContent = `${dias.length} días`;
    $('days-table-body').innerHTML = dias.map((x) => {
      const pMan = x.pnl_manual_usd ?? x.pnl_usd;
      const pBot = x.pnl_bot_usd ?? 0;
      const nMan = x.n_trades_manual ?? x.n_trades;
      const nBot = x.n_trades_bot ?? 0;
      return `
        <tr class="clickable-row" data-date="${x.fecha}">
          <td class="mono"><strong>${x.fecha}</strong></td>
          <td class="num">${fmtUsd(x.balance_inicio_usd)}</td>
          <td class="num">${fmtUsd(x.balance_fin_usd)}</td>
          <td class="num ${clsVal(pMan)}"><strong>${fmtUsd(pMan, true)}</strong> <span style="color:var(--text-muted)">(${nMan})</span></td>
          <td class="num ${pBot === 0 ? 'cyan' : clsVal(pBot)}"><strong>${fmtUsd(pBot, true)}</strong> <span style="color:var(--text-muted)">(${nBot})</span></td>
          <td class="num ${clsVal(x.pnl_usd)}"><strong>${fmtUsd(x.pnl_usd, true)}</strong></td>
          <td class="num ${clsVal(x.roi_pct)}">${fmtPct(x.roi_pct, true)}</td>
          <td class="num">${x.win_rate_pct.toFixed(1)}%</td>
          <td class="num neg">-${fmtUsd(x.max_dd_usd)}</td>
        </tr>`;
    }).join('');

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

  function renderBotCalendar(d) {
    const y = state.botCalYear;
    const m = state.botCalMonth;
    $('bot-cal-month-label').textContent = `${MONTHS_ES[m]} ${y}`;

    const botDias = (d.bot && d.bot.dias) ? d.bot.dias : [];
    const dayMap = new Map(botDias.map((x) => [x.fecha, x]));
    const firstDay = new Date(y, m, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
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
        html += `
          <div class="cal-cell has-trades ${cls}">
            <span class="cal-day-num">${day}</span>
            <span class="cal-pnl ${clsVal(info.pnl_usd)}">${fmtUsd(info.pnl_usd, true)}</span>
            <span class="cal-meta mono">${info.n_trades}tr • ${fmtPct(info.roi_pct, true)}</span>
          </div>`;
      }
    }
    $('bot-cal-grid').innerHTML = html;
  }

  function renderBotSection(d) {
    const bot = d.bot || {};
    const mb = bot.metricas || { n_trades: 0, wins: 0, losses: 0, be: 0, win_rate_pct: 0, net_pnl_usd: 0, gross_profit_usd: 0, gross_loss_usd: 0, profit_factor: 0, payoff_ratio: 0, avg_win_usd: 0, avg_loss_usd: 0, expectancy_usd: 0, gain_twr_pct: 0, max_dd_usd: 0, max_dd_pct: 0, sharpe_trade: 0, sortino_trade: 0, friccion_total_usd: 0, total_lots: 0, avg_dur_min: 0, longs: { n: 0, wr_pct: 0, pnl_usd: 0 }, shorts: { n: 0, wr_pct: 0, pnl_usd: 0 }, racha_actual: { tipo: 'NEUTRO', n: 0 } };
    const est = bot.estado || {};
    const c = d.cuenta;
    const lims = bot.ordenes_pendientes || [];
    const openB = bot.posiciones_abiertas || [];
    const tradesB = bot.trades || [];

    const netEl = $('bot-kpi-net');
    netEl.textContent = fmtUsd(mb.net_pnl_usd, true);
    netEl.className = `kpi-value mono ${clsVal(mb.net_pnl_usd)}`;
    $('bot-kpi-exp').textContent = `Exp ${fmtUsd(mb.expectancy_usd, true)}`;
    $('bot-kpi-gross').textContent = `Bruto +${fmtUsd(mb.gross_profit_usd)} / -${fmtUsd(mb.gross_loss_usd)}`;

    const twrEl = $('bot-kpi-twr');
    twrEl.textContent = fmtPct(mb.gain_twr_pct, true);
    twrEl.className = `kpi-value mono ${clsVal(mb.gain_twr_pct)}`;
    $('bot-kpi-hoy').textContent = `Hoy ${fmtUsd(c.pnl_hoy_bot_usd, true)}`;
    $('bot-kpi-mes').textContent = `Mes ${fmtUsd(c.pnl_mes_bot_usd, true)} • 7d ${fmtUsd(c.pnl_7d_bot_usd, true)}`;

    $('bot-kpi-pf').textContent = mb.n_trades ? (mb.profit_factor >= 99 ? '∞' : mb.profit_factor.toFixed(2)) : '—';
    $('bot-kpi-payoff').textContent = `Payoff ${mb.n_trades ? (mb.payoff_ratio >= 99 ? '∞' : mb.payoff_ratio.toFixed(2) + 'x') : '—'}`;
    $('bot-kpi-avg').textContent = `AvgW ${fmtUsd(mb.avg_win_usd)} • AvgL -${fmtUsd(mb.avg_loss_usd)}`;

    $('bot-kpi-wr').textContent = mb.n_trades ? `${mb.win_rate_pct.toFixed(2)}%` : '—';
    const rb = mb.racha_actual || { tipo: 'NEUTRO', n: 0 };
    $('bot-kpi-streak').textContent = rb.n > 0 ? `Racha ${rb.tipo === 'WIN' ? '+' : '-'}${rb.n}` : 'En espera';
    $('bot-kpi-wl').textContent = `${mb.n_trades} trades (${mb.wins}W / ${mb.losses}L)`;

    $('bot-kpi-limit-tag').textContent = `${lims.length} Limit`;
    $('bot-kpi-live').textContent = `${openB.length} abiertas`;
    $('bot-kpi-flot').textContent = `Flotante Bot: ${fmtUsd(c.flotante_bot_usd, true)}`;

    $('bot-kpi-umb').textContent = `Umb ${est.umbral_actual ?? '0.55'}`;
    $('bot-kpi-senales').textContent = `${est.senales_auditadas_total ?? 0} señales`;
    $('bot-kpi-tope').textContent = `Tope SL: ${est.tope_microcapital_usd ? fmtUsd(est.tope_microcapital_usd) : 'CRO'} • ${est.miembros_activos_n ?? 0} módulos`;

    $('bot-status-pill').textContent = est.activo ? `Bot Activo (${(est.actualizado_local || '').slice(11, 16)})` : 'Sin telemetría';

    // Calendario y gráfico del Bot
    renderBotCalendar(d);

    const diasBot = bot.dias || [];
    const labelsBot = diasBot.length ? diasBot.map((x) => x.fecha) : (d.dias || []).map((x) => x.fecha);
    const dataBot = diasBot.length ? diasBot.map((x) => x.pnl_usd) : (d.dias || []).map((x) => x.pnl_bot_usd ?? 0);
    makeChart('chart-bot-daily', {
      type: 'bar',
      data: {
        labels: labelsBot,
        datasets: [{
          label: 'PnL Diario Bot ($)',
          data: dataBot,
          backgroundColor: dataBot.map((v) => (v >= 0 ? 'rgba(56,189,248,0.82)' : 'rgba(245,158,11,0.82)')),
          borderRadius: 6,
        }],
      },
      options: {
        ...CHART_BASE_OPTS,
        scales: { ...CHART_BASE_OPTS.scales, y: { ...CHART_BASE_OPTS.scales.y, beginAtZero: true } },
      },
    });

    // Órdenes Limit + Posiciones Abiertas del Bot
    const rowsLive = [
      ...openB.map((p) => `
        <tr>
          <td class="mono">${esc(p.trade_id)}</td>
          <td><span class="side-pill ${p.side === 'BUY' ? 'side-buy' : 'side-sell'}">VIVA ${p.side}</span></td>
          <td><strong>${esc(p.symbol)}</strong></td>
          <td class="mono">${esc(p.timeframe)} • ${esc(p.estrategia)}</td>
          <td class="num">${p.volume}</td>
          <td class="num">${p.price_open}</td>
          <td class="num">${p.sl || '—'}</td>
          <td class="num">${p.tp || '—'}</td>
          <td class="mono ${clsVal(p.profit_usd)}"><strong>${fmtUsd(p.profit_usd, true)}</strong></td>
        </tr>`),
      ...lims.map((o) => `
        <tr>
          <td class="mono">${esc(o.order_id)}</td>
          <td><span class="tag-pill" style="background:var(--amber-soft);color:var(--amber)">${esc(o.type)}</span></td>
          <td><strong>${esc(o.symbol)}</strong></td>
          <td class="mono">${esc(o.timeframe)} • ${esc(o.estrategia)}</td>
          <td class="num">${o.volume}</td>
          <td class="num">${o.price_open}</td>
          <td class="num">${o.sl || '—'}</td>
          <td class="num">${o.tp || '—'}</td>
          <td class="mono">${esc(o.creada_local.slice(5, 16))}</td>
        </tr>`),
    ];
    $('bot-limits-body').innerHTML = rowsLive.length
      ? rowsLive.join('')
      : '<tr><td colspan="9" style="text-align:center;color:var(--text-muted)">Sin órdenes Limit ni posiciones abiertas del bot actualmente.</td></tr>';

    // Últimas señales auditadas
    const sigs = est.ultimas_senales || [];
    $('bot-signals-body').innerHTML = sigs.length
      ? sigs.map((s) => `
        <tr>
          <td class="mono">${esc(s.fecha_local.slice(11))}</td>
          <td><strong>${esc(s.activo)}</strong></td>
          <td class="mono">${esc(s.tf)}</td>
          <td class="mono">${esc(s.estrategia)}</td>
          <td><span class="side-pill ${s.lado === 'BUY' ? 'side-buy' : 'side-sell'}">${esc(s.lado)}</span></td>
          <td class="num">${s.prob_ml > 0 ? (s.prob_ml * 100).toFixed(1) + '%' : '—'}</td>
          <td><span class="tag-pill" title="${esc(s.motivo)}">${esc(s.decision)}</span></td>
        </tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted)">Sin señales auditadas recientes.</td></tr>';

    // Métricas técnicas del Bot
    renderStatList('stats-bot-detail', [
      ['PnL Neto Bot', fmtUsd(mb.net_pnl_usd, true), clsVal(mb.net_pnl_usd)],
      ['Ganancia / Pérdida Bruta', `+${fmtUsd(mb.gross_profit_usd)} / -${fmtUsd(mb.gross_loss_usd)}`],
      ['Profit Factor / Payoff', mb.n_trades ? `${mb.profit_factor >= 99 ? '∞' : mb.profit_factor.toFixed(2)} / ${mb.payoff_ratio >= 99 ? '∞' : mb.payoff_ratio.toFixed(2) + 'x'}` : 'Sin cierres aún'],
      ['Drawdown Máx. Bot', `-${fmtUsd(mb.max_dd_usd)} (-${mb.max_dd_pct.toFixed(2)}%)`],
      ['Longs / Shorts Bot', `${mb.longs.n} (${fmtUsd(mb.longs.pnl_usd, true)}) / ${mb.shorts.n} (${fmtUsd(mb.shorts.pnl_usd, true)})`],
      ['Volumen / Duración Media', `${mb.total_lots.toFixed(3)} lotes • ${mb.avg_dur_min} min`],
      ['Fricción Bot (Swaps+Com.)', fmtUsd(mb.friccion_total_usd, true)],
      ['Presupuesto Diario CRO (20%)', `${fmtUsd(est.presupuesto_disponible_usd)} / ${fmtUsd(est.presupuesto_diario_usd)}`, 'cyan'],
      ['Trinquete ML / Racha Pérd.', `Umbral ${est.umbral_actual ?? '0.55'} • Racha ${est.racha_perdidas_actual ?? 0}`],
    ]);

    // Estrategias y Activos del Bot
    const strats = bot.por_estrategia || [];
    $('bot-strat-body').innerHTML = strats.length
      ? strats.map((s) => `
        <tr>
          <td><strong>${esc(s.estrategia)}</strong></td>
          <td class="num">${s.n_trades}</td>
          <td class="num">${s.wins}/${s.losses}</td>
          <td class="num">${s.wr_pct.toFixed(1)}%</td>
          <td class="num">${s.profit_factor >= 99 ? '∞' : s.profit_factor.toFixed(2)}</td>
          <td class="num ${clsVal(s.expectancy_usd)}">${fmtUsd(s.expectancy_usd, true)}</td>
          <td class="num ${clsVal(s.net_pnl_usd)}"><strong>${fmtUsd(s.net_pnl_usd, true)}</strong></td>
        </tr>`).join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted)">El bot aún no registra cierres en este ciclo.</td></tr>';

    const symsB = bot.por_activo || [];
    $('bot-sym-body').innerHTML = symsB.length
      ? symsB.map((s) => `
        <tr>
          <td><strong>${esc(s.symbol)}</strong></td>
          <td class="num">${s.n_trades}</td>
          <td class="num">${s.wins}/${s.losses}</td>
          <td class="num">${s.wr_pct.toFixed(1)}%</td>
          <td class="num">${s.profit_factor >= 99 ? '∞' : s.profit_factor.toFixed(2)}</td>
          <td class="num ${clsVal(s.net_pnl_usd)}"><strong>${fmtUsd(s.net_pnl_usd, true)}</strong></td>
        </tr>`).join('')
      : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">El bot aún no registra cierres en este ciclo.</td></tr>';

    // Bitácora cerrada del Bot
    $('bot-trades-count-tag').textContent = `${tradesB.length} trades`;
    $('bot-ledger-body').innerHTML = tradesB.length
      ? tradesB.map((t) => `
        <tr>
          <td class="mono">#${t.seq_id}</td>
          <td class="mono" style="color:var(--text-dim)">${esc(t.trade_id)}</td>
          <td class="mono">${t.open_local.slice(5, 16)} → ${t.close_local.slice(11, 16)}</td>
          <td><strong>${esc(t.symbol)}</strong></td>
          <td class="mono">${esc(t.timeframe)} • ${esc(t.estrategia)}</td>
          <td><span class="side-pill ${t.side === 'BUY' ? 'side-buy' : 'side-sell'}">${t.side}</span></td>
          <td class="num">${t.vol_in}</td>
          <td class="num">${t.price_in}</td>
          <td class="num">${t.price_out}</td>
          <td class="num">${t.dur_min}m</td>
          <td><span class="tag-pill">${esc(t.etiqueta_cierre)}</span></td>
          <td class="num ${clsVal(t.net_pnl)}"><strong>${fmtUsd(t.net_pnl, true)}</strong></td>
        </tr>`).join('')
      : '<tr><td colspan="12" style="text-align:center;color:var(--text-muted)">Aún no hay operaciones cerradas del bot desde el inicio del ciclo (27 Dic 21:25). En cuanto el bot cierre una operación, aparecerá aquí y en el calendario automáticamente.</td></tr>';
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
    const mt = d.metricas_total || d.metricas;

    $('audit-badge').textContent = a.cuadre_verificado ? 'CUADRE EXACTO ($0.00)' : `DIF ${fmtUsd(a.diferencia_usd, true)}`;
    $('audit-badge').className = `badge ${a.cuadre_verificado ? 'badge-verified' : 'badge-warn'}`;

    renderStatList('audit-reconciliation', [
      ['Capital Inicial del Ciclo', fmtUsd(c.capital_inicial_ciclo_usd)],
      ['Depósitos / Retiros Post-Ancla', `+${fmtUsd(mt.depositos_post_usd)} / -${fmtUsd(mt.retiros_post_usd)}`],
      ['PnL Neto Manual', `${fmtUsd(a.pnl_manual_usd, true)} (${a.n_trades_manual} tr)`, clsVal(a.pnl_manual_usd)],
      ['PnL Neto Bot SUNDAY 4.0', `${fmtUsd(a.pnl_bot_usd, true)} (${a.n_trades_bot} tr)`, a.pnl_bot_usd === 0 ? 'cyan' : clsVal(a.pnl_bot_usd)],
      ['Balance Reconstruido (Man + Bot)', fmtUsd(a.balance_reconstruido_usd)],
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
    const header = ['Seq', 'Origen', 'ID', 'Apertura', 'Cierre', 'Activo', 'Lado', 'Vol', 'Entrada', 'Salida', 'DurMin', 'Bruto', 'Swap', 'Comision', 'PnLNeto', 'CierreTipo', 'BalanceDespues'];
    const lines = [header.join(',')];
    rows.forEach((t) => {
      lines.push([
        t.seq_id, t.origen || 'MANUAL', t.trade_id, `"${t.open_local}"`, `"${t.close_local}"`, `"${t.symbol}"`,
        t.side, t.vol_in, t.price_in, t.price_out, t.dur_min, t.gross_profit, t.swap,
        t.commission, t.net_pnl, t.etiqueta_cierre, t.balance_despues_usd
      ].join(','));
    });
    downloadFile(`libro_cuenta_sunday4_${new Date().toISOString().slice(0, 10)}.csv`, lines.join('\n'), 'text/csv');
  }

  function exportJSON() {
    if (!state.data) return;
    downloadFile(`libro_cuenta_snapshot_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(state.data, null, 2), 'application/json');
  }

  function fmtCountdownMin(minVal) {
    const m = Number(minVal || 0);
    if (m <= 0) return 'EN CURSO';
    if (m < 60) return `en ${m}m`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    if (h < 24) return remM > 0 ? `en ${h}h ${remM}m` : `en ${h}h`;
    const d = Math.floor(h / 24);
    const remH = h % 24;
    return remH > 0 ? `en ${d}d ${remH}h` : `en ${d}d`;
  }

  function semClass(nivel) {
    const u = String(nivel || 'VERDE').toUpperCase();
    if (u === 'ROJO') return 'sem-rojo';
    if (u === 'AMBAR') return 'sem-ambar';
    return 'sem-verde';
  }

  function renderPulitzerSuite(d) {
    const pul = (d.suite && d.suite.pulitzer) || null;
    if (!pul) return;

    const sem = String(pul.semaforo || 'VERDE').toUpperCase();
    const sCls = semClass(sem);
    const topDot = $('pulitzer-top-dot');
    const topTag = $('pulitzer-top-tag');
    if (topDot) topDot.className = `sem-dot ${sCls}`;
    if (topTag) {
      const cnt = pul.contadores || {};
      const extra = cnt.altos_2h > 0 ? `${cnt.altos_2h} ALTO` : (cnt.flashes_recientes_6h > 0 ? `${cnt.flashes_recientes_6h} FLASH` : sem);
      topTag.textContent = extra;
    }

    const dDot = $('drawer-sem-dot');
    const dBadge = $('drawer-sem-badge');
    const dBanner = $('drawer-sem-banner');
    if (dDot) dDot.className = `sem-dot ${sCls}`;
    if (dBadge) {
      dBadge.textContent = sem;
      dBadge.className = `badge ${sem === 'ROJO' ? 'badge-warn' : (sem === 'AMBAR' ? 'badge-real' : 'badge-verified')}`;
    }
    if (dBanner) {
      dBanner.textContent = pul.motivo_semaforo || 'Sin alertas macro.';
      dBanner.className = `drawer-banner ${sCls}`;
    }
    if ($('drawer-updated')) {
      $('drawer-updated').textContent = `Actualizado: ${pul.actualizado_local || '--'}`;
    }

    // Impacto por activo
    const impList = $('drawer-impact-list');
    if (impList) {
      const items = pul.impacto_activos || [];
      impList.innerHTML = items.map((it) => {
        const scCls = it.score > 0.2 ? 'pos' : (it.score < -0.2 ? 'neg' : 'neu');
        return `
          <div class="impact-item">
            <div class="impact-top">
              <strong class="mono">${esc(it.activo)}</strong>
              <span class="micro-tag mono ${scCls}">${esc(it.sesgo_macro)}${it.score ? ` (${it.score > 0 ? '+' : ''}${it.score.toFixed(2)})` : ''}</span>
            </div>
            <div class="news-summary">${esc(it.lectura)}</div>
          </div>
        `;
      }).join('') || '<div class="news-summary">Sin activos en foco todavía.</div>';
    }

    // Flashes y noticias
    const newsList = $('drawer-news-list');
    const noticias = pul.noticias || [];
    if ($('drawer-flashes-count')) {
      $('drawer-flashes-count').textContent = `${(pul.contadores || {}).flashes_total || 0} flashes`;
    }
    if (newsList) {
      newsList.innerHTML = noticias.map((n) => {
        const isFlash = String(n.urgencia).toUpperCase() === 'FLASH';
        const sc = Number(n.score_sentimiento || 0);
        const scCls = sc > 0 ? 'pos' : (sc < 0 ? 'neg' : 'neu');
        const edad = (n.edad_min !== null && n.edad_min !== undefined)
          ? (n.edad_min < 60 ? `hace ${n.edad_min}m` : `hace ${Math.floor(n.edad_min / 60)}h`)
          : n.fecha_local;
        const chips = Object.entries(n.activos_afectados || {}).map(([sym, val]) => {
          const c = Number(val) > 0 ? 'pos' : (Number(val) < 0 ? 'neg' : '');
          return `<span class="news-chip mono ${c}">${esc(sym)} ${Number(val) > 0 ? '+' : ''}${Number(val).toFixed(2)}</span>`;
        }).join('');
        return `
          <article class="news-item ${isFlash ? 'is-flash' : ''}">
            <div class="news-top">
              <span class="micro-tag">${esc(n.fuente)} • ${esc(n.urgencia)}</span>
              <span class="mono ${scCls}" style="font-size:10.5px;">${esc(edad)} • Score ${sc > 0 ? '+' : ''}${sc.toFixed(2)}</span>
            </div>
            <div class="news-title">${esc(n.titular)}</div>
            ${n.resumen ? `<div class="news-summary">${esc(n.resumen)}</div>` : ''}
            ${chips ? `<div class="news-chips">${chips}</div>` : ''}
          </article>
        `;
      }).join('') || '<div class="news-summary">Sin titulares recientes en el feed.</div>';
    }

    // Calendario macro
    const calList = $('drawer-cal-list');
    const eventos = pul.calendario || [];
    if ($('drawer-cal-count')) {
      $('drawer-cal-count').textContent = `${(pul.contadores || {}).calendario_vigentes || eventos.length} vigentes`;
    }
    if (calList) {
      calList.innerHTML = eventos.map((ev) => {
        const imp = String(ev.impacto || 'MEDIO').toUpperCase();
        const badgeCls = imp === 'CRITICO' || imp === 'ALTO' ? 'badge-warn' : (imp === 'MEDIO' ? 'badge-real' : 'badge-verified');
        return `
          <div class="cal-macro-item">
            <div class="cal-macro-top">
              <div>
                <span class="badge ${badgeCls}">${esc(ev.divisa)} • ${esc(imp)}</span>
                <strong style="margin-left:6px;">${esc(ev.evento)}</strong>
              </div>
              <span class="mono cyan" style="font-size:11px;white-space:nowrap;">${esc(fmtCountdownMin(ev.minutos_restantes))}</span>
            </div>
            <div class="news-summary mono">${esc(ev.fecha_local)}</div>
          </div>
        `;
      }).join('') || '<div class="news-summary">Sin eventos pendientes en el calendario actual.</div>';
    }
  }

  function renderCroCopilot(d) {
    const cro = (d.suite && d.suite.copiloto_cro) || null;
    if (!cro) return;

    const est = String(cro.estado_global || 'VERDE').toUpperCase();
    if ($('cro-global-dot')) $('cro-global-dot').className = `sem-dot ${semClass(est)}`;

    const alertas = cro.alertas || [];
    const alertasCrit = alertas.filter((a) => a.nivel === 'ROJO' || a.nivel === 'AMBAR');
    if ($('cro-alerts-pill')) {
      $('cro-alerts-pill').textContent = alertasCrit.length > 0 ? `${alertasCrit.length} alerta(s)` : 'Disciplina OK';
      $('cro-alerts-pill').className = `pill-count mono ${alertasCrit.length > 0 ? 'pill-limit' : ''}`;
    }

    const tel = cro.telemetria_bot || {};
    if ($('cro-risk-mode-pill')) {
      if (tel.disponible) {
        $('cro-risk-mode-pill').textContent = tel.microcapital_activa
          ? `Micro $${Number(tel.max_riesgo_sl_usd || 4.5).toFixed(2)} (${tel.avance_hacia_dinamico_pct}%)`
          : 'Dinámico 1%-2%';
      } else {
        $('cro-risk-mode-pill').textContent = 'Bot: --';
      }
    }

    const ctrl = cro.control_gestion_bot || {};
    const esAuto = ctrl.modo !== 'MANUAL_CTRL';
    if ($('cro-bot-ctrl-pill')) {
      $('cro-bot-ctrl-pill').textContent = esAuto ? 'SL Bot: Protegido (Auto)' : 'SL Bot: Libre (Manual)';
    }
    if ($('cro-budget-mini') && tel.disponible) {
      $('cro-budget-mini').textContent = `Disp. Bot: ${fmtUsd(tel.presupuesto_disponible_usd)} / ${fmtUsd(tel.presupuesto_diario_usd)}`;
    }
    if ($('cro-trinquete-tag') && tel.disponible) {
      $('cro-trinquete-tag').textContent = `ML ${tel.umbral_ml_pct}% • Racha ${tel.racha_perdidas}/${tel.racha_gatillo}`;
    }

    // Recordatorios
    const remEl = $('cro-reminders-list');
    if (remEl) {
      remEl.innerHTML = (cro.recordatorios || []).map((r) => {
        const cls = r.estado === 'ALERTA' ? 'estado-alerta' : (r.estado === 'PROTEGER' ? 'estado-proteger' : '');
        return `
          <div class="cro-rem-item ${cls}">
            <strong>${esc(r.titulo)}</strong>
            <span class="mono">${esc(r.valor)}</span>
          </div>
        `;
      }).join('');
    }

    // Checklist interactivo persistido por día en localStorage
    const chkEl = $('cro-checklist-box');
    const storageKey = `aquarius_chk_${cro.fecha_local || 'hoy'}`;
    let savedChk = {};
    try { savedChk = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch (_) { savedChk = {}; }
    const chkItems = cro.checklist_base || [];
    const doneCount = chkItems.filter((c) => !!savedChk[c.id]).length;
    if ($('cro-checklist-progress')) $('cro-checklist-progress').textContent = `${doneCount}/${chkItems.length}`;
    if (chkEl) {
      chkEl.innerHTML = chkItems.map((c) => {
        const isChecked = !!savedChk[c.id];
        return `
          <label class="cro-chk-label ${isChecked ? 'checked' : ''}">
            <input type="checkbox" data-chk-id="${esc(c.id)}" ${isChecked ? 'checked' : ''} />
            <span>${esc(c.texto)}</span>
          </label>
        `;
      }).join('');
      chkEl.querySelectorAll('input[type="checkbox"]').forEach((inp) => {
        inp.addEventListener('change', () => {
          savedChk[inp.dataset.chkId] = inp.checked;
          try { localStorage.setItem(storageKey, JSON.stringify(savedChk)); } catch (_) {}
          renderCroCopilot(state.data);
        });
      });
    }

    // Alertas adaptativas
    const alEl = $('cro-alerts-list');
    if (alEl) {
      if (alertas.length === 0) {
        alEl.innerHTML = '<div class="cro-alert-box lvl-ok">Sin señales de Tilt, sobre-correlación ni desgaste horario en este momento.</div>';
      } else {
        alEl.innerHTML = alertas.map((a) => {
          const lvl = String(a.nivel || 'INFO').toLowerCase();
          return `
            <div class="cro-alert-box lvl-${esc(lvl)}">
              <div class="cro-alert-cat">${esc(a.categoria)}</div>
              <div class="cro-alert-title">${esc(a.titulo)}</div>
              <div class="cro-alert-detail">${esc(a.detalle)}</div>
            </div>
          `;
        }).join('');
      }
    }

    // Telemetría Bot
    const telEl = $('cro-bot-telemetry');
    if (telEl) {
      if (tel.disponible) {
        telEl.innerHTML = `
          <div class="cro-tel-pill"><span>Riesgo Vivo Bot</span><strong class="mono">${fmtUsd(tel.riesgo_vivo_usd)}</strong></div>
          <div class="cro-tel-pill"><span>Asegurado Trailing</span><strong class="mono pos">${fmtUsd(tel.ganancia_asegurada_ts_usd)}</strong></div>
          <div class="cro-tel-pill"><span>Avance a $${Number(tel.umbral_dinamico_usd || 150).toFixed(0)}</span><strong class="mono cyan">${tel.avance_hacia_dinamico_pct}%</strong></div>
          <div class="cro-tel-pill"><span>Presupuesto 20%</span><strong class="mono">${fmtUsd(tel.presupuesto_disponible_usd)}</strong></div>
        `;
      } else {
        telEl.innerHTML = '';
      }
    }

    // Control de gestión bot
    const grp = $('bot-mgmt-mode-group');
    if (grp) {
      grp.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mgmt === (ctrl.modo || 'AUTO_BOT'));
        btn.disabled = !state.isLocalApi;
      });
    }
    if ($('cro-ctrl-scope')) {
      $('cro-ctrl-scope').textContent = state.isLocalApi ? 'Local Editable' : 'Solo lectura web';
    }
    if ($('cro-ctrl-desc')) {
      $('cro-ctrl-desc').textContent = ctrl.descripcion || '';
    }
    const rulesEl = $('cro-ctrl-rules');
    if (rulesEl) {
      rulesEl.innerHTML = esAuto
        ? '<span class="rule-chip locked">SL Bot Bloqueado (Sentinel)</span><span class="rule-chip open">TP Editable</span><span class="rule-chip open">Trailing Stop Auto ON</span>'
        : '<span class="rule-chip open">SL Libre (Manual)</span><span class="rule-chip open">TP Editable</span><span class="rule-chip">Trailing Bot OFF (Fijo)</span>';
    }
  }

  async function saveBotManagementMode(modo) {
    if (!state.isLocalApi) {
      showToast('El cambio de gestión del Bot solo está disponible en modo local (127.0.0.1:8095).', 'info');
      return;
    }
    try {
      const res = await fetch('/api/preferencias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clave: 'modo_gestion_bot', valor: modo }),
      });
      const out = await res.json();
      if (!res.ok || !out.ok) throw new Error(out.error || 'Error guardando preferencia');
      showToast(
        modo === 'AUTO_BOT'
          ? 'Modalidad cambiada a Autogestión Bot (SL Protegido + Trailing ON).'
          : 'Modalidad cambiada a Gestión Manual (SL/TP editables, entrada fija).',
        'ok'
      );
      await loadSnapshot(true);
    } catch (err) {
      showToast(`Error: ${err.message}`, 'err');
    }
  }

  function setPulitzerDrawer(open) {
    state.pulitzerOpen = Boolean(open);
    const dr = $('pulitzer-drawer');
    const bd = $('pulitzer-backdrop');
    if (dr) {
      dr.classList.toggle('open', state.pulitzerOpen);
      dr.setAttribute('aria-hidden', state.pulitzerOpen ? 'false' : 'true');
    }
    if (bd) {
      bd.classList.toggle('hidden', !state.pulitzerOpen);
    }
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
        if (state.data) setTimeout(() => Object.values(state.charts).forEach((c) => { if (c) { c.resize(); c.update('none'); } }), 50);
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

    $('bot-cal-prev').addEventListener('click', () => {
      state.botCalMonth -= 1;
      if (state.botCalMonth < 0) { state.botCalMonth = 11; state.botCalYear -= 1; }
      if (state.data) renderBotCalendar(state.data);
    });
    $('bot-cal-next').addEventListener('click', () => {
      state.botCalMonth += 1;
      if (state.botCalMonth > 11) { state.botCalMonth = 0; state.botCalYear += 1; }
      if (state.data) renderBotCalendar(state.data);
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

    // AQUARIUS PROFX: Drawer PULITZER + Copiloto CRO
    if ($('btn-pulitzer-drawer')) {
      $('btn-pulitzer-drawer').addEventListener('click', () => setPulitzerDrawer(!state.pulitzerOpen));
    }
    if ($('btn-pulitzer-close')) {
      $('btn-pulitzer-close').addEventListener('click', () => setPulitzerDrawer(false));
    }
    if ($('pulitzer-backdrop')) {
      $('pulitzer-backdrop').addEventListener('click', () => setPulitzerDrawer(false));
    }
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && state.pulitzerOpen) setPulitzerDrawer(false);
    });

    const toggleCro = () => {
      state.croCollapsed = !state.croCollapsed;
      if ($('cro-body')) $('cro-body').classList.toggle('collapsed', state.croCollapsed);
      if ($('btn-cro-toggle')) $('btn-cro-toggle').textContent = state.croCollapsed ? '▸ Mostrar' : '▾ Ocultar';
    };
    if ($('btn-cro-toggle')) {
      $('btn-cro-toggle').addEventListener('click', (e) => { e.stopPropagation(); toggleCro(); });
    }
    if ($('cro-toggle-head')) {
      $('cro-toggle-head').addEventListener('click', toggleCro);
    }
    if ($('bot-mgmt-mode-group')) {
      $('bot-mgmt-mode-group').querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => saveBotManagementMode(btn.dataset.mgmt));
      });
    }

    let lastWebFetchMs = Date.now();
    // Local: refresco en vivo cada 15s | Web 24/7: comprueba nuevos datos cada 5 min (para captar cada ciclo 2h sin recargar)
    setInterval(() => {
      if (document.hidden) return;
      if (state.isLocalApi) {
        loadSnapshot(false);
      } else if ((Date.now() - lastWebFetchMs) >= 300000) {
        lastWebFetchMs = Date.now();
        loadSnapshot(false);
      }
    }, 15000);

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !state.isLocalApi && (Date.now() - lastWebFetchMs) >= 60000) {
        lastWebFetchMs = Date.now();
        loadSnapshot(false);
      }
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadSnapshot(false);
  });
})();
