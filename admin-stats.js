// Sales stats built from the quote requests in Supabase.
const salesStats = {
    panel: document.querySelector('#sales-stats'),
    days: document.querySelector('#stats-days'),
    rows: null,

    async load(token, isCurrent) {
        if (!this.rows) this.panel.textContent = 'Loading sales stats…';
        let rows;
        try {
            try {
                rows = await fetchAllQuotes(token, 'submitted_at,coverage,stage,lead_source');
            } catch (error) {
                if (error.code !== '42703' && error.code !== 'PGRST204') throw error;
                try {
                    rows = await fetchAllQuotes(token, 'submitted_at,coverage,stage');
                } catch (inner) {
                    if (inner.code !== '42703' && inner.code !== 'PGRST204') throw inner;
                    rows = await fetchAllQuotes(token, 'submitted_at,coverage');
                }
            }
        } catch (error) {
            if (!isCurrent()) return;
            if (error.status === 401 || error.status === 403) throw error;
            const notice = document.createElement('p');
            notice.className = 'admin-notice';
            notice.textContent = error.status === 404 ? 'Sales stats will appear once the quote dashboard is set up.'
                : 'Could not load sales stats. Use Refresh all to try again.';
            this.panel.replaceChildren(notice);
            return;
        }
        if (!isCurrent()) return;
        this.rows = rows;
        this.render();
    },

    render() {
        const rows = this.rows;
        if (!rows) return;
        const days = Number(this.days.value);
        const start = days ? Date.now() - days * 86400000 : 0;
        const inRange = rows.filter(row => Date.parse(row.submitted_at) >= start);
        const hasStages = rows.some(row => row.stage);
        const hasSources = rows.some(row => row.lead_source);
        const won = inRange.filter(row => row.stage === 'won').length;
        const lost = inRange.filter(row => row.stage === 'closed').length;
        const open = inRange.filter(row => row.stage && row.stage !== 'won' && row.stage !== 'closed').length;
        const firstLead = inRange.length ? Math.min(...inRange.map(row => Date.parse(row.submitted_at))) : Date.now();
        const spanDays = days || Math.max(1, (Date.now() - firstLead) / 86400000);
        const perWeek = inRange.length / Math.max(1, spanDays / 7);

        const tiles = [
            ['Leads', inRange.length.toLocaleString()],
            ['Leads per week', perWeek.toFixed(perWeek < 10 ? 1 : 0)],
            ['Won', hasStages ? won.toLocaleString() : '—'],
            ['Close rate', hasStages ? this.rate(won, won + lost) : '—'],
            ['Still open', hasStages ? open.toLocaleString() : '—']
        ];
        const totals = document.createElement('dl');
        totals.className = 'admin-metrics analytics-totals';
        for (const [label, value] of tiles) {
            const tile = document.createElement('div');
            const name = document.createElement('dt');
            name.textContent = label;
            const amount = document.createElement('dd');
            amount.textContent = value;
            tile.append(name, amount);
            totals.append(tile);
        }
        const note = document.createElement('p');
        note.className = 'analytics-date-note';
        note.textContent = 'Close rate counts leads marked Won against those marked Won or Closed. '
            + 'Leads are grouped by the date they came in.';

        const grids = document.createElement('div');
        grids.className = 'analytics-breakdowns';
        grids.append(this.table('By coverage', 'Coverage', this.groupBy(inRange, row =>
            row.coverage === 'Rental' ? 'Renters' : row.coverage), hasStages));
        if (hasSources) {
            grids.append(this.table('By lead source', 'Source', this.groupBy(inRange, row =>
                sourceLabels[row.lead_source] ?? row.lead_source), hasStages));
        }
        if (hasStages) {
            const stageNames = Object.fromEntries([...quoteFilter.options].map(option => [option.value, option.textContent]));
            const counts = new Map([...quoteFilter.options].slice(1).map(option => [option.textContent, 0]));
            for (const row of inRange) {
                const label = stageNames[row.stage] ?? row.stage;
                counts.set(label, (counts.get(label) ?? 0) + 1);
            }
            grids.append(this.simpleTable('Pipeline by stage', 'Stage', 'Leads', [...counts]));
        }
        this.panel.replaceChildren(note, totals, this.weeklyChart(inRange, days, firstLead), grids);
        if (!inRange.length) {
            const empty = document.createElement('p');
            empty.textContent = 'No quote requests in this date range yet.';
            this.panel.append(empty);
        }
    },

    rate(part, whole) {
        return whole ? Math.round(part / whole * 100) + '%' : '—';
    },

    groupBy(rows, key) {
        const groups = new Map();
        for (const row of rows) {
            const name = key(row) || 'Unknown';
            const group = groups.get(name) ?? { leads: 0, won: 0, lost: 0 };
            group.leads += 1;
            if (row.stage === 'won') group.won += 1;
            if (row.stage === 'closed') group.lost += 1;
            groups.set(name, group);
        }
        return [...groups].sort((a, b) => b[1].leads - a[1].leads);
    },

    table(title, dimension, groups, hasStages) {
        const columns = hasStages ? [dimension, 'Leads', 'Won', 'Close rate'] : [dimension, 'Leads'];
        const rows = groups.map(([name, group]) => hasStages
            ? [name, group.leads.toLocaleString(), group.won.toLocaleString(), this.rate(group.won, group.won + group.lost)]
            : [name, group.leads.toLocaleString()]);
        return this.render_table(title, columns, rows);
    },

    simpleTable(title, dimension, metric, pairs) {
        return this.render_table(title, [dimension, metric], pairs.map(([name, count]) => [name, count.toLocaleString()]));
    },

    render_table(title, columns, rows) {
        const section = document.createElement('section');
        section.className = 'admin-record';
        const heading = document.createElement('h3');
        heading.textContent = title;
        section.append(heading);
        if (!rows.length) {
            const empty = document.createElement('p');
            empty.textContent = 'No data for this date range.';
            section.append(empty);
            return section;
        }
        const table = document.createElement('table');
        table.className = 'analytics-table';
        const header = table.createTHead().insertRow();
        for (const label of columns) {
            const cell = document.createElement('th');
            cell.scope = 'col';
            cell.textContent = label;
            header.append(cell);
        }
        const body = table.createTBody();
        for (const values of rows) {
            const line = body.insertRow();
            for (const value of values) line.insertCell().textContent = value;
        }
        section.append(table);
        return section;
    },

    weeklyChart(rows, days, firstLead) {
        const section = document.createElement('section');
        section.className = 'admin-record analytics-trend';
        const heading = document.createElement('h3');
        heading.textContent = 'Leads per week';
        section.append(heading);
        const weekMs = 7 * 86400000;
        const span = days ? days * 86400000 : Date.now() - firstLead;
        const weeks = Math.min(52, Math.max(4, Math.ceil(span / weekMs)));
        const end = Date.now();
        const leads = new Array(weeks).fill(0);
        const won = new Array(weeks).fill(0);
        for (const row of rows) {
            const index = weeks - 1 - Math.floor((end - Date.parse(row.submitted_at)) / weekMs);
            if (index < 0 || index >= weeks) continue;
            leads[index] += 1;
            if (row.stage === 'won') won[index] += 1;
        }
        const chart = document.createElement('canvas');
        chart.width = 800;
        chart.height = 160;
        chart.setAttribute('role', 'img');
        chart.setAttribute('aria-label', `Leads per week for the last ${weeks} weeks: ${leads.join(', ')}. `
            + `Won per week: ${won.join(', ')}.`);
        const ctx = chart.getContext('2d');
        if (!ctx) return section;
        const max = Math.max(1, ...leads);
        const step = chart.width / weeks;
        const top = 18;
        leads.forEach((value, index) => {
            const height = Math.round(value / max * (chart.height - top - 4));
            ctx.fillStyle = '#cbb193';
            ctx.fillRect(index * step + 1, chart.height - height, Math.max(2, step - 4), height);
            const wonHeight = Math.round(won[index] / max * (chart.height - top - 4));
            ctx.fillStyle = '#594737';
            ctx.fillRect(index * step + 1, chart.height - wonHeight, Math.max(2, step - 4), wonHeight);
            if (value && step >= 18) {
                ctx.fillStyle = '#2e2115';
                ctx.font = '12px system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(String(value), index * step + step / 2, chart.height - height - 4);
            }
        });
        const legend = document.createElement('p');
        legend.className = 'analytics-date-note stats-legend';
        const all = document.createElement('span');
        all.className = 'stats-key stats-key-leads';
        all.textContent = 'All leads';
        const closed = document.createElement('span');
        closed.className = 'stats-key stats-key-won';
        closed.textContent = 'Won';
        legend.append(all, closed, ` · oldest week on the left, this week on the right`);
        section.append(chart, legend);
        return section;
    }
};

salesStats.days.addEventListener('change', () => salesStats.render());
