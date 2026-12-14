// Add leads by hand and export every quote request to a spreadsheet (CSV).
// Uses token, quotesPath, reviewsApi, sourceLabels, priorityLabels and helpers from reviews-admin.js.
const addLeadForm = document.querySelector('#add-lead');
const addLeadToggle = document.querySelector('#add-lead-toggle');
const addLeadFeedback = addLeadForm.querySelector('[data-lead-feedback]');
const addLeadAddress = addLeadForm.querySelector('[data-lead-address]');
const exportLeads = document.querySelector('#export-leads');

function showAddLead(open) {
    addLeadForm.hidden = !open;
    addLeadToggle.setAttribute('aria-expanded', String(open));
    if (open) {
        addLeadFeedback.textContent = '';
        syncLeadAddress();
        addLeadForm.elements.first_name.focus();
    } else {
        addLeadToggle.focus();
    }
}

function syncLeadAddress() {
    // The database keeps an address only on homeowners requests.
    addLeadAddress.hidden = addLeadForm.elements.coverage.value !== 'Homeowners';
}

addLeadToggle.addEventListener('click', () => showAddLead(addLeadForm.hidden));
addLeadForm.querySelector('[data-cancel-lead]').addEventListener('click', () => {
    addLeadForm.reset();
    showAddLead(false);
});
addLeadForm.elements.coverage.addEventListener('change', syncLeadAddress);

addLeadForm.addEventListener('submit', async event => {
    event.preventDefault();
    const activeToken = token;
    if (!activeToken) return;
    const values = Object.fromEntries(new FormData(addLeadForm));
    for (const key of Object.keys(values)) values[key] = values[key].trim();
    if (!values.phone && !values.email) {
        addLeadFeedback.textContent = 'Add a phone number or an email so you can reach this lead.';
        addLeadForm.elements.phone.focus();
        return;
    }
    if (values.coverage === 'Homeowners' && !values.property_address) {
        addLeadFeedback.textContent = 'Homeowners leads need a property address.';
        addLeadForm.elements.property_address.focus();
        return;
    }
    if (values.coverage !== 'Homeowners') values.property_address = '';
    values.follow_up_on = values.follow_up_on || null;
    values.stage = 'new';
    const save = addLeadForm.querySelector('button[type="submit"]');
    save.disabled = true;
    addLeadFeedback.textContent = 'Saving lead…';
    try {
        await reviewsApi.request(quotesPath, { method: 'POST', token: activeToken, prefer: 'return=minimal', body: values });
        if (token !== activeToken) return;
        addLeadForm.reset();
        showAddLead(false);
        status.textContent = `Lead saved: ${values.first_name} ${values.last_name}.`;
        queues.quotes.page = 0;
        await refreshDashboard('quotes');
        await Promise.all([loadMetrics(activeToken), salesStats.load(activeToken, () => token === activeToken)]);
    } catch (error) {
        if (token !== activeToken) return;
        if (error.status === 401) showError(error);
        else if (error.code === '42703' || error.code === 'PGRST204' || error.code === '42501' || error.status === 403) {
            addLeadFeedback.textContent = 'Adding leads needs the lead-tools database update (lead-tools.sql) in Supabase.';
        } else {
            addLeadFeedback.textContent = 'Could not save this lead. Check the details and try again.';
        }
    } finally {
        save.disabled = false;
    }
});

function csvCell(value) {
    let text = value === null || value === undefined ? '' : String(value);
    // Stop spreadsheet apps from running anything that looks like a formula.
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return /[",\n\r]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

async function fetchAllQuotes(activeToken, select) {
    const rows = [];
    const batch = 1000;
    for (let offset = 0; offset < 20000; offset += batch) {
        const page = await reviewsApi.request(
            `${quotesPath}?select=${select}&order=submitted_at.desc,id.desc&limit=${batch}&offset=${offset}`,
            { token: activeToken });
        rows.push(...page);
        if (page.length < batch) break;
    }
    return rows;
}

exportLeads.addEventListener('click', async () => {
    const activeToken = token;
    if (!activeToken) return;
    exportLeads.disabled = true;
    status.textContent = 'Preparing your spreadsheet…';
    const base = 'submitted_at,first_name,last_name,phone,email,coverage,property_address,message';
    const columns = [
        ['submitted_at', 'Received'], ['first_name', 'First name'], ['last_name', 'Last name'], ['phone', 'Phone'],
        ['email', 'Email'], ['coverage', 'Coverage'], ['property_address', 'Property address'],
        ['stage', 'Stage'], ['priority', 'Priority'], ['follow_up_on', 'Follow-up date'],
        ['lead_source', 'Lead source'], ['message', 'Message'], ['admin_notes', 'Private notes']
    ];
    try {
        let rows;
        try {
            rows = await fetchAllQuotes(activeToken, base + ',stage,admin_notes,priority,follow_up_on,lead_source');
        } catch (error) {
            if (error.code !== '42703' && error.code !== 'PGRST204') throw error;
            rows = await fetchAllQuotes(activeToken, base);
        }
        if (token !== activeToken) return;
        const stageNames = Object.fromEntries([...quoteFilter.options].map(option => [option.value, option.textContent]));
        const readable = {
            submitted_at: value => new Date(value).toLocaleString(),
            coverage: value => value === 'Rental' ? 'Renters' : value,
            stage: value => stageNames[value] ?? value,
            priority: value => priorityLabels[value] ?? value,
            lead_source: value => sourceLabels[value] ?? value
        };
        const lines = [columns.map(([, label]) => csvCell(label)).join(',')];
        for (const row of rows) {
            lines.push(columns.map(([key]) => csvCell(row[key] != null && readable[key] ? readable[key](row[key]) : row[key])).join(','));
        }
        const file = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = `brodieinsures-leads-${localToday()}.csv`;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 10000);
        status.textContent = `Exported ${rows.length.toLocaleString()} quote request${rows.length === 1 ? '' : 's'}.`;
    } catch (error) {
        if (token === activeToken) showError(error, 'Could not export the quote requests. Please try again.');
    } finally {
        exportLeads.disabled = false;
    }
});
