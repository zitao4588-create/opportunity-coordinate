import { test } from 'node:test';
import assert from 'node:assert/strict';
import { directoryGroup } from '../lib/opportunity-schema.ts';
import { buildSearchFromState, readStateFromSearch, matchesSearch, sortOpportunities } from '../lib/radar-state.ts';

test('search, ordering and URL state survive a return visit', () => {
  const first = readStateFromSearch('?view=human&category=human-cn&q=Upwork&fav=1&page=2');
  assert.equal(first.humanCategory, '真人国内');
  assert.deepEqual(readStateFromSearch(buildSearchFromState(first)), first);
  assert.equal(readStateFromSearch('?view=human&category=constructor').humanCategory, '真人国外');
  assert.ok(matchesSearch(['upwork'], first.q));
  const rows = [{name:'B'}, {name:'A'}];
  assert.equal(sortOpportunities(rows, 'name', false)[0].name, 'A');
  assert.equal(rows[0].name, 'B');
});

test('spending channels go to the risk group regardless of S3', () => {
  const row = {is_agent_radar:true, lifecycle_stage:'S3', money_direction:'spend', evidence_urls:['https://example.org/']};
  assert.equal(directoryGroup(row), 'pitfall');
  assert.equal(directoryGroup({...row, lifecycle_stage:'S5', lifecycle_reason:'campaign_ended'}), null);
});
