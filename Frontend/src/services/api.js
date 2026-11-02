const BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export async function searchScholars(query) {
  const res = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to search scholars');
  }
  return res.json();
}

export async function fetchScholarProfile(id, type = 'scholar') {
  const res = await fetch(`${BASE_URL}/api/scholar/${encodeURIComponent(id)}?type=${type}`);
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || 'Failed to fetch scholar profile');
  }
  return res.json();
}

export async function fetchPresets() {
  const res = await fetch(`${BASE_URL}/api/presets`);
  if (!res.ok) {
    throw new Error('Failed to fetch presets');
  }
  return res.json();
}

export async function downloadExcel(scholarData) {
  const res = await fetch(`${BASE_URL}/api/export/excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scholarData)
  });

  if (!res.ok) {
    throw new Error('Failed to generate Excel report');
  }

  const blob = await res.blob();
  const safeName = (scholarData.name || 'Scholar').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeName}_Citations_Report.xlsx`;

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}

export async function downloadCsv(scholarData) {
  const res = await fetch(`${BASE_URL}/api/export/csv`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scholarData)
  });

  if (!res.ok) {
    throw new Error('Failed to generate CSV export');
  }

  const blob = await res.blob();
  const safeName = (scholarData.name || 'Scholar').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeName}_Publications.csv`;

  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
  document.body.removeChild(a);
}
