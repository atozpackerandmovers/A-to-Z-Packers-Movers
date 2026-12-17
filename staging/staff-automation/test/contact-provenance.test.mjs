import assert from 'node:assert/strict';
import test from 'node:test';
import {makeStaffAutomation} from '../core.mjs';

test('Only a provably customer-owned contact is handed off for dialing', async () => {
  const dueDate = '2026-12-12', staffId = 'fixture-staff';
  const task = {staffId, dueDate, status: 'Pending', title: 'Example callback'};
  const rows = [
    {...task, id: 'staff-only', contact: '9800000001', contactSource: 'staff-mobile'},
    {...task, id: 'verified', contact: '+91 98000 00002', contactSource: 'verified-customer-record', staffPhones: ['9800000001']},
    {...task, id: 'staff-collision', contact: '+91 98000 00001', contactSource: 'verified-customer-record', staffPhones: ['09800000001']},
    {...task, id: 'legacy', contact: '9800000003'},
    {...task, id: 'invalid', contact: 'not known', contactSource: 'verified-customer-record'},
    {...task, staffId: 'different-staff', id: 'excluded'}
  ];
  const service = makeStaffAutomation({
    staffId, serviceSubject: 'fixture-service',
    clock: () => Date.parse(dueDate + 'T04:30:00Z'),
    authenticate: async () => ({subject:'fixture-service', scopes:['staff.today.read']}),
    store: {
      listAssignedByDate: async () => rows,
      scheduleAtomic: async () => assert.fail('Read must not write')
    }
  });
  const handoff = await service.today('local fixture');
  assert.equal(handoff.length, 5);
  const callReady = handoff.filter(row => row.contactStatus === 'verified');
  assert.deepEqual(callReady.map(row => [row.taskId, row.contact]), [['verified', '+919800000002']]);
  assert.ok(handoff.filter(row => row.taskId !== 'verified').every(row =>
    row.contactStatus === 'hold-for-verification' && row.contact === ''));
});
