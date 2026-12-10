const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('executions.html','utf8');
function extract(start,end){return source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+1));}
function environment(){
  const ctx={AZPAdvanceLedger:require('../salary-advance-ledger.js'),allData:[],AZP_SALARY_OPENING_DATE:'2026-09-28',AZP_SALARY_POLICY_EPOCH:'2026-09-28-fixed-monthly-v1',AZP_SALARY_FORMULA_VERSION:'FIXED_MONTHLY_V9_CARRY',azpAttJoinDate:s=>s.joining_date,azpSalaryIndiaToday:()=> '2026-12-10',parseDateForCalc:x=>x||'',azpSalaryAddDays:(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),azpSalaryLiveRecordId:s=>'live-'+s.id,normName:v=>String(v||'').toLowerCase(),azpSalaryDayCount:(a,b)=>(Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000+1,azpSalaryRound:n=>Math.round((Number(n||0)+Number.EPSILON)*100)/100,azpAttSettings:()=>({}),azpAttDateEligible:()=>true,azpAttDayMap:()=>new Map(),azpAttDayData:(s,d)=>({status:d==='2026-10-05'?'Absent':d==='2026-10-26'?'Half Day':'Present',r:{}}),azpSalaryOneTimeRows:()=>[]};
  vm.createContext(ctx);
  vm.runInContext(extract('    function azpSalaryRateDate(', '    function getStaffSalarySetting('),ctx);
  vm.runInContext(extract('    function azpSalaryRecordMatchesStaff(', '    function azpSalaryClaimedSourceIds('),ctx);
  vm.runInContext(extract('    function azpSalaryMonthList(', '    function azpSalarySavedAdjustment('),ctx);
  return ctx;
}
const staff={id:'employee-1',master_id:'employee-1',name:'Synthetic Employee',role:'Indoor Staff',joining_date:'2026-07-30'};
test('October payroll cycle revision preserves previous cycle and deducts one absence plus a half day once',()=>{
  const ctx=environment(),legacy={monthly_salary:9000};
  const revision=ctx.azpNextSalaryRates(legacy,11000,'2026-09-30',staff.joining_date);
  const master={...revision,monthly_salary:11000};
  ctx.getStaffSalarySetting=()=>({monthly_salary:11000,salary_rate_at:date=>ctx.azpSalaryRateOn(master,date)});
  const sept=ctx.buildLiveSalarySettlement(staff,'2026-08-30','2026-09-29');
  const oct=ctx.buildLiveSalarySettlement(staff,'2026-09-30','2026-10-29');
  assert.equal(sept.salary_gross,9000);
  assert.equal(sept.attendance_earned_salary,9000);
  assert.equal(oct.salary_gross,11000);
  assert.equal(oct.salary_deduction,550);
  assert.equal(oct.attendance_earned_salary,10450);
  ctx.allData.push({id:'live-employee-1',module:'salaryFinalApproval',master_id:'employee-1',manual_paid_amount:19450,manual_paid_cycle_start:'2026-08-30',salary_payment_policy:ctx.AZP_SALARY_POLICY_EPOCH});
  assert.equal(ctx.buildLiveSalarySettlement(staff,'2026-08-30','2026-10-29').final_salary_payable,0);
});
test('mid-cycle raise uses the exact date and preserves historical and scheduled future rates',()=>{
  const ctx=environment(),first={...ctx.azpNextSalaryRates({monthly_salary:9000},11000,'2026-10-01',staff.joining_date),monthly_salary:11000};
  const second={...ctx.azpNextSalaryRates(first,12000,'2027-01-01',staff.joining_date),monthly_salary:12000};
  for(const [date,amount] of [['2026-09-30',9000],['2026-10-01',11000],['2026-12-31',11000],['2027-01-01',12000]])assert.equal(ctx.azpSalaryRateOn(second,date),amount);
  ctx.getStaffSalarySetting=()=>({monthly_salary:11000,salary_rate_at:date=>ctx.azpSalaryRateOn(second,date)});
  const oct=ctx.buildLiveSalarySettlement(staff,'2026-09-30','2026-10-29');
  assert.equal(oct.salary_gross,10933.33);
  assert.equal(oct.salary_deduction,550);
});
test('invalid, blank, or out-of-order revision dates cannot replace rate history',()=>{
  const ctx=environment(),base={monthly_salary:9000};
  for(const date of ['', '2026-02-30','2026-07-01'])assert.ok(ctx.azpNextSalaryRates(base,11000,date,staff.joining_date).error);
  const first={...ctx.azpNextSalaryRates(base,11000,'2026-10-01',staff.joining_date),monthly_salary:11000};
  assert.ok(ctx.azpNextSalaryRates(first,12000,'2026-10-01',staff.joining_date).error);
  assert.ok(ctx.azpNextSalaryRates(first,11000,'',staff.joining_date).error);
  assert.equal(ctx.azpNextSalaryRates(first,11000,'2026-10-01',staff.joining_date).salary_rate_history.length,1);
});
test('Staff Salary Master exposes date input and readback label',()=>{
  assert.match(source, /\['salary_effective_date','Salary Rate Effective From','date'\]/);
  assert.match(source, /Rate effective from: /);
});
