'use client';

import { useState } from 'react';

const defaultRepos = (process.env.NEXT_PUBLIC_GIT_REPOS || '')
  .split(/[ ,\n\r\t]+/)
  .map((repo) => repo.trim())
  .filter(Boolean)
  .join(', ');

export default function Home() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [gitToken, setGitToken] = useState('');
  const [repos, setRepos] = useState(defaultRepos); // Textarea for multiple URLs
  const [authorEmail, setAuthorEmail] = useState('');
  const [status, setStatus] = useState('');
  const [reportPreview, setReportPreview] = useState(null);

  async function handleGenerate(e) {
    e.preventDefault();
    setStatus('Generating report...');
    setReportPreview(null);
    try {
      const res = await fetch('/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, gitToken, repos, authorEmail })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate');
      
      setReportPreview(data);
      setStatus('Report generated successfully!');
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }

  async function handleSyncOdoo() {
    setStatus('Syncing to Odoo...');
    try {
      const res = await fetch('/api/odoo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: reportPreview.items, date })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to sync');
      setStatus('Successfully synced to Odoo!');
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 font-sans text-slate-900">
      <div className="max-w-4xl mx-auto space-y-8">
        
        {/* Header Section */}
        <div className="text-center">
          <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight sm:text-5xl">
            Git Report Automation
          </h1>
          <p className="mt-3 text-lg text-slate-500">
            Otomatisasi pembuatan laporan harian dari commit Anda langsung ke Odoo Timesheet & Email. Mendukung GitHub & GitLab.
          </p>
        </div>

        {/* Configuration Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
            <h2 className="text-xl font-semibold text-slate-800">Pengaturan Laporan</h2>
            <p className="text-sm text-slate-500 mt-1">Masukkan URL repositori dan target waktu laporan Anda.</p>
          </div>
          
          <form onSubmit={handleGenerate} className="p-6 space-y-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              {/* Date Input */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Tanggal Laporan
                </label>
                <input 
                  type="date" 
                  value={date} 
                  onChange={e => setDate(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  required
                />
              </div>

              {/* Email Input */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Email Git Author <span className="text-slate-400 font-normal">(Bisa &gt; 1, pisahkan koma)</span>
                </label>
                <input 
                  type="text" 
                  value={authorEmail} 
                  onChange={e => setAuthorEmail(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  placeholder="faisal@wgs-id.com, fhlevi2804@gmail.com"
                  required
                />
              </div>

              {/* Token Input */}
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Access Token <span className="text-slate-400 font-normal">(GitLab Private Token / GitHub Token)</span>
                </label>
                <input 
                  type="password" 
                  value={gitToken} 
                  onChange={e => setGitToken(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  placeholder="Token Anda (wajib untuk repo private/self-hosted)"
                />
              </div>

              {/* Repo Input */}
              <div className="sm:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  URL Repositori <span className="text-slate-400 font-normal">(Pisahkan dengan spasi atau koma jika lebih dari satu)</span>
                </label>
                <textarea 
                  value={repos} 
                  onChange={e => setRepos(e.target.value)}
                  rows="3"
                  className="w-full border border-slate-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                  placeholder="https://gitlab.antm.tech/antam/web/ist-antam-web-cms.git&#10;https://gitlab.antm.tech/antam/web/ist-antam-web-ecommerce.git"
                  required
                />
              </div>
            </div>
            
            <div className="pt-4 border-t border-slate-100">
              <button 
                type="submit" 
                disabled={status.includes('Generating')}
                className="w-full sm:w-auto bg-blue-600 text-white font-medium px-8 py-3 rounded-lg hover:bg-blue-700 focus:ring-4 focus:ring-blue-500/30 transition-all disabled:opacity-70 flex items-center justify-center gap-2"
              >
                {status.includes('Generating') ? (
                  <>
                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                    </svg>
                    Sedang Memproses AI...
                  </>
                ) : 'Tarik & Hasilkan Laporan'}
              </button>
            </div>
          </form>
        </div>

        {/* Status Message */}
        {status && !status.includes('Generating') && (
          <div className={`p-4 rounded-xl border ${status.includes('Error') ? 'bg-red-50 text-red-800 border-red-200' : 'bg-emerald-50 text-emerald-800 border-emerald-200'} transition-all`}>
            <div className="flex items-center gap-3">
              {status.includes('Error') ? '⚠️' : '✅'} 
              <span className="font-medium">{status}</span>
            </div>
          </div>
        )}

        {/* Report Preview */}
        {reportPreview && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                <h2 className="text-xl font-semibold text-slate-800">Preview Odoo Timesheet</h2>
                <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-0.5 rounded-full">
                  {reportPreview.commitsCount} Commits Ditemukan
                </span>
              </div>
              <div className="p-6">
                <ul className="space-y-3">
                  {reportPreview.items.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
                      <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                        item.status === 'done' ? 'bg-emerald-100 text-emerald-700' :
                        item.status === 'wip' ? 'bg-amber-100 text-amber-700' :
                        'bg-slate-200 text-slate-700'
                      }`}>
                        {item.status}
                      </span>
                      <span className="text-slate-700 mt-0.5">{item.task}</span>
                    </li>
                  ))}
                </ul>
              </div>
              
              <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex gap-4">
                <button 
                  onClick={handleSyncOdoo}
                  disabled={status.includes('Syncing')}
                  className="bg-emerald-600 text-white font-medium px-6 py-2.5 rounded-lg hover:bg-emerald-700 focus:ring-4 focus:ring-emerald-500/30 transition-all disabled:opacity-70 flex items-center justify-center gap-2"
                >
                  {status.includes('Syncing') ? 'Menyinkronkan...' : 'Kirim ke Odoo'}
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/50">
                <h2 className="text-xl font-semibold text-slate-800">Preview Teks Laporan (Email)</h2>
              </div>
              <div className="p-6">
                <pre className="bg-slate-800 text-slate-200 p-6 rounded-xl overflow-x-auto font-mono text-sm shadow-inner leading-relaxed">
                  {reportPreview.text}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
