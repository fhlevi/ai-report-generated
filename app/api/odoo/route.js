import { NextResponse } from 'next/server';
import { syncTimesheetEntries } from '../../../src/odooClient';
import config from '../../../src/config';

export async function POST(req) {
  try {
    const { items, date } = await req.json();

    if (!items || !items.length) {
      return NextResponse.json({ error: 'No items to sync' }, { status: 400 });
    }

    // Set config targetDate override for odooClient
    if (date) {
      config.targetDate = date;
    }

    // Use total hours from config
    const workHours = config.workHours;
    const ids = await syncTimesheetEntries(items, workHours);

    return NextResponse.json({ success: true, ids });
  } catch (error) {
    console.error('[API Odoo Error]', error);
    return NextResponse.json({ 
      error: error.message || 'Failed to sync to Odoo' 
    }, { status: 500 });
  }
}

