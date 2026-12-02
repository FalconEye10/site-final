import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://lsuxzfblbkqpcolujdlo.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxzdXh6ZmJsYmtxcGNvbHVqZGxvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwNTA1ODksImV4cCI6MjEwMTYyNjU4OX0.YWO1JIeEuXTdtm-MAWFdKNHSYb4YPcOOEPmllMu02sU';
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

console.log('================================================================');
console.log('🧪 TEST COMPLET AUDIT: TOATE FUNCȚIILE ȘI TOATE CALCULELE');
console.log('================================================================\n');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition, testName, details = '') {
  totalTests++;
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } else {
    console.error(`  ❌ [FAIL] ${testName} - ${details}`);
    failedTests++;
  }
}

// ============================================================================
// 1. TESTARE CALCUL FINANCIAR & COTIZAȚII
// ============================================================================
console.log('--- 1. TESTARE CALCULE COTIZAȚII & TREZORERIE ---');

const COTIZATIE_LUNARA_PRE_OCT = 15;
const COTIZATIE_LUNARA_OCT_PLUS = 20;

function getFeeForMonth(year, monthIndex0Based) {
  if (year < 2026) return COTIZATIE_LUNARA_PRE_OCT;
  if (year === 2026 && monthIndex0Based < 9) return COTIZATIE_LUNARA_PRE_OCT;
  return COTIZATIE_LUNARA_OCT_PLUS;
}

assert(getFeeForMonth(2026, 6) === 15, 'Cotizație Iulie 2026 (luna 6): 15 RON');
assert(getFeeForMonth(2026, 7) === 15, 'Cotizație August 2026 (luna 7): 15 RON');
assert(getFeeForMonth(2026, 8) === 15, 'Cotizație Septembrie 2026 (luna 8): 15 RON');
assert(getFeeForMonth(2026, 9) === 20, 'Cotizație Octombrie 2026 (luna 9): 20 RON');
assert(getFeeForMonth(2026, 10) === 20, 'Cotizație Noiembrie 2026 (luna 10): 20 RON');
assert(getFeeForMonth(2027, 0) === 20, 'Cotizație Ianuarie 2027 (an 2027): 20 RON');

// ============================================================================
// 2. TESTARE LEDGER ȘI DATORII
// ============================================================================
console.log('\n--- 2. TESTARE FORMULE CALCUL DATORIE ȘI ISTORIC LUNI ---');

function calculateDebt(joinDateStr, totalPaid = 0, targetY = 2026, targetM = 10) { // Noiembrie 2026
  let currentY = 2026;
  let currentM = 7; // Aug 2026
  if (joinDateStr) {
    const d = new Date(joinDateStr);
    if (!isNaN(d.getTime())) {
      const parsed = new Date(d.getFullYear(), d.getMonth(), 1);
      const startColl = new Date(2026, 7, 1);
      if (parsed > startColl) {
        currentY = parsed.getFullYear();
        currentM = parsed.getMonth();
      }
    }
  }

  let totalExpected = 0;
  while (currentY < targetY || (currentY === targetY && currentM <= targetM)) {
    totalExpected += getFeeForMonth(currentY, currentM);
    currentM++;
    if (currentM > 11) {
      currentM = 0;
      currentY++;
    }
  }

  const safePaid = Math.max(0, Number(totalPaid) || 0);
  return Math.max(0, totalExpected - safePaid);
}

// În Noiembrie 2026: Aug(15) + Sep(15) + Oct(20) + Nov(20) = 70 RON total așteptat
assert(calculateDebt('2025-10-01', 0, 2026, 10) === 70, 'Membru vechi fără plăți în Noiembrie: datorie 70 RON (15+15+20+20)');
assert(calculateDebt('2025-10-01', 30, 2026, 10) === 40, 'Membru vechi care a plătit 30 RON (Aug+Sep): datorie 40 RON (Oct+Nov)');
assert(calculateDebt('2025-10-01', 70, 2026, 10) === 0, 'Membru vechi care a plătit 70 RON: datorie 0 RON');
assert(calculateDebt('2025-10-01', 100, 2026, 10) === 0, 'Membru vechi cu avans (100 RON plătit vs 70 datorat): datorie 0 RON (nu devine negativă)');
assert(calculateDebt('2026-10-05', 0, 2026, 10) === 40, 'Membru nou înscris în Octombrie 2026: datorie 40 RON (Oct+Nov)');

// ============================================================================
// 3. TESTARE CALIFICATIV & RATĂ DE PREZENȚĂ
// ============================================================================
console.log('\n--- 3. TESTARE FORMULE CALIFICATIV ȘI RATĂ PREZENȚĂ ---');

function calculateQualification(p, e, u, status = 'active', role = 'member') {
  if (role?.toLowerCase() === 'admin' || status?.toLowerCase() === 'admin') {
    return { rate: '—', qualification: 'Board', percentage: 0 };
  }
  if (status?.toLowerCase() === 'passive') {
    return { rate: '100%', qualification: 'Pasiv', percentage: 100 };
  }

  const presences = Math.max(0, isNaN(p) ? 0 : p);
  const unexcused = Math.max(0, isNaN(u) ? 0 : u);
  const totalRelevant = presences + unexcused;

  let percentage = 100;
  if (totalRelevant > 0) {
    percentage = (presences / totalRelevant) * 100;
  }

  const rateStr = Math.round(percentage) + '%';
  let qualification = 'Critic';
  if (percentage === 100) qualification = 'Maxim';
  else if (percentage >= 85) qualification = 'Excelent';
  else if (percentage >= 75) qualification = 'Foarte Bine';
  else if (percentage >= 65) qualification = 'Satisfăcător';

  return { rate: rateStr, qualification, percentage };
}

assert(calculateQualification(10, 5, 0, 'active', 'member').qualification === 'Maxim' && calculateQualification(10, 5, 0).rate === '100%', '10 prezențe, 0 nemotivate: Maxim (100%)');
assert(calculateQualification(9, 2, 1, 'active', 'member').qualification === 'Excelent' && calculateQualification(9, 2, 1).rate === '90%', '9 prezențe, 1 nemotivată: Excelent (90%)');
assert(calculateQualification(8, 0, 2, 'active', 'member').qualification === 'Foarte Bine' && calculateQualification(8, 0, 2).rate === '80%', '8 prezențe, 2 nemotivate: Foarte Bine (80%)');
assert(calculateQualification(7, 1, 3, 'active', 'member').qualification === 'Satisfăcător' && calculateQualification(7, 1, 3).rate === '70%', '7 prezențe, 3 nemotivate: Satisfăcător (70%)');
assert(calculateQualification(5, 0, 5, 'active', 'member').qualification === 'Critic' && calculateQualification(5, 0, 5).rate === '50%', '5 prezențe, 5 nemotivate: Critic (50%)');
assert(calculateQualification(0, 0, 0, 'active', 'admin').qualification === 'Board' && calculateQualification(0, 0, 0, 'active', 'admin').rate === '—', 'Cont Admin / Board: Exonerat ("—", "Board")');
assert(calculateQualification(0, 0, 5, 'passive', 'member').qualification === 'Pasiv' && calculateQualification(0, 0, 5, 'passive', 'member').rate === '100%', 'Membru Pasiv: Nepenalizat ("100%", "Pasiv")');

// ============================================================================
// 4. TESTARE BUGET ȘI SOLD NUMERAR DIN MAPĂ (5.663 LEI)
// ============================================================================
console.log('\n--- 4. TESTARE CALCUL SOLDURI BUGET & CASIERIE ---');

const INITIAL_TREASURY_BALANCE = 5663;

function computeKpis(transactions, duesPayments = [], folderCashBalance = INITIAL_TREASURY_BALANCE) {
  const isSettled = tx => tx.status === 'platit';
  const directIncome = transactions.filter(tx => isSettled(tx) && tx.type === 'venit').reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
  const settledExpense = transactions.filter(tx => isSettled(tx) && tx.type === 'cheltuiala').reduce((acc, tx) => acc + (Number(tx.amount) || 0), 0);
  const duesIncome = duesPayments.filter(p => p.status !== 'Anulat').reduce((acc, p) => acc + (Number(p.amount) || 0), 0);

  const settledIncome = directIncome + duesIncome;
  const currentBalance = folderCashBalance + directIncome - settledExpense;

  return {
    currentBalance,
    settledIncome,
    settledExpense,
    duesIncome,
    directIncome
  };
}

const mockTx = [
  { id: '1', type: 'venit', amount: 500, status: 'platit' },
  { id: '2', type: 'cheltuiala', amount: 200, status: 'platit' },
  { id: '3', type: 'cheltuiala', amount: 100, status: 'asteptare' }, // Not settled
];
const mockDues = [
  { id: 'd1', amount: 70, status: 'Valid' },
  { id: 'd2', amount: 50, status: 'Anulat' }
];

const kpis = computeKpis(mockTx, mockDues, 5663);
assert(kpis.currentBalance === 5663 + 500 - 200, `Soldul curent disponibil reflectă exact banii din mapă (5663) + intrări (500) - ieșiri (200) = 5963 RON`);
assert(kpis.duesIncome === 70, 'Cotizațiile valide sunt contorizate corect (70 RON)');
assert(kpis.settledExpense === 200, 'Cheltuielile realizate exclud tranzacțiile în așteptare (200 RON)');

// ============================================================================
// 5. TESTARE PREVENIRE DUBLĂ CONTORIZARE LA REDESCHIDERE ȘI FINALIZARE
// ============================================================================
console.log('\n--- 5. TESTARE PREVENIRE DUBLĂ ACORDARE ORE LA REDESCHIDERE ---');

function simulateFinalize(event, members, fallbackHours) {
  const wasAlreadyClosed = Boolean(event.attendanceClosed);
  const prevDuration = Number(event.durationHours) || 0;

  const result = members.map(m => {
    const prevRsvp = event.rsvps?.[m.id] || 'none';
    const rsvp = event.rsvps?.[m.id] || 'unexcused';
    let hours = m.hours || 0;

    let addedHours = 0;
    if (rsvp === 'present') {
      const alreadyReceived = wasAlreadyClosed && prevRsvp === 'present';
      addedHours = alreadyReceived ? Math.max(0, fallbackHours - prevDuration) : fallbackHours;
    }
    return { id: m.id, hours: hours + addedHours };
  });

  return result;
}

const sampleEvent = {
  id: 'evt_1',
  attendanceClosed: false,
  durationHours: null,
  rsvps: { 'M1': 'present', 'M2': 'unexcused' }
};
const sampleMembers = [
  { id: 'M1', hours: 10 },
  { id: 'M2', hours: 4 }
];

// Finalizare inițială la 2 ore
const firstFinalize = simulateFinalize(sampleEvent, sampleMembers, 2);
assert(firstFinalize.find(m => m.id === 'M1').hours === 12, 'Prima finalizare: M1 primește +2 ore (10 -> 12 ore)');
assert(firstFinalize.find(m => m.id === 'M2').hours === 4, 'Prima finalizare: M2 nemotivat rămâne cu 4 ore');

// Re-deschidere și re-finalizare cu ACEEAȘI durată (2 ore)
const reopenedEventSameHours = {
  ...sampleEvent,
  attendanceClosed: true,
  durationHours: 2,
  rsvps: { 'M1': 'present', 'M2': 'unexcused' }
};
const membersAfterFirst = [
  { id: 'M1', hours: 12 },
  { id: 'M2', hours: 4 }
];
const secondFinalizeSame = simulateFinalize(reopenedEventSameHours, membersAfterFirst, 2);
assert(secondFinalizeSame.find(m => m.id === 'M1').hours === 12, 'Re-finalizare cu aceeași durată: M1 NU primește ore duble (rămâne 12 ore)');

// Re-deschidere și re-finalizare cu durată mărită (3 ore în loc de 2)
const secondFinalizeIncreased = simulateFinalize(reopenedEventSameHours, membersAfterFirst, 3);
assert(secondFinalizeIncreased.find(m => m.id === 'M1').hours === 13, 'Re-finalizare cu durată mărită de la 2 la 3h: M1 primește exact diferența (+1h -> 13 ore)');

// ============================================================================
// 6. TESTARE CONECTIVITATE LIVE BAZĂ DE DATE SUPABASE
// ============================================================================
console.log('\n--- 6. TESTARE BAZĂ DE DATE ȘI PARITATE STRUCTURĂ SUPABASE ---');

async function testDatabase() {
  const { data: members, error: memErr } = await supabase.from('members').select('id, name, hours, stats, presences, excusedAbsences, unexcusedAbsences').limit(5);
  assert(!memErr && members.length > 0, `Interogare membri Supabase (Total: ${members.length} eșantion)`);

  const { data: events, error: evtErr } = await supabase.from('events').select('id, title, attendanceClosed, durationHours').limit(5);
  assert(!evtErr && events.length > 0, `Interogare evenimente Supabase (Total: ${events.length} eșantion)`);

  const { data: payments, error: payErr } = await supabase.from('payments').select('id, amount, month').limit(5);
  assert(!payErr && payments && payments.length > 0, `Interogare plăți trezorerie Supabase (Total: ${payments ? payments.length : 0} eșantion)`);

  console.log('\n================================================================');
  console.log(`🎉 RAPORT FINAL TESTE: ${passedTests} REUȘITE / ${failedTests} EȘUATE (Total: ${totalTests} teste verificate)`);
  console.log('================================================================\n');

  if (failedTests > 0) process.exit(1);
}

testDatabase().catch(err => {
  console.error('Fatal DB test error:', err);
  process.exit(1);
});
