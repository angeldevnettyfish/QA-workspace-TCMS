from copy import deepcopy

import pytest

from app.board_merge import BoardConflict, merge_board
from test_srs_workflows import client

EMPTY = {'people': [], 'sprints': []}
BOARD = {
    'people': [
        {'id': 'a', 'name': 'Alice', 'tasks': [{'id': 'one', 'title': 'Login', 'status': 'To Do', 'estimate': 1, 'history': [], 'entries': []}]},
        {'id': 'b', 'name': 'Bob', 'tasks': [{'id': 'two', 'title': 'Logout', 'status': 'To Do', 'estimate': 2}]},
    ],
    'sprints': [{'id': 's1', 'name': 'Sprint', 'start': '2026-11-20', 'end': '2026-12-01'}],
}


def save(client, board, base):
    return client.put('/api/resources/scrum', json={
        'people': board['people'], 'sprints': board['sprints'],
        'base': {'people': base['people'], 'sprints': base['sprints']},
        'revision': base.get('_revision', 0),
    })


def setup(client):
    response = save(client, BOARD, EMPTY)
    assert response.status_code == 200, response.text
    return response.json()


def test_stale_users_edit_different_tasks_without_lost_updates(client):
    baseline = setup(client)
    alice, bob = deepcopy(baseline), deepcopy(baseline)
    alice['people'][0]['tasks'][0]['status'] = 'Done'
    bob['people'][1]['tasks'][0]['estimate'] = 8
    assert save(client, alice, baseline).status_code == 200
    result = save(client, bob, baseline)
    assert result.status_code == 200, result.text
    assert result.json()['people'][0]['tasks'][0]['status'] == 'Done'
    assert result.json()['people'][1]['tasks'][0]['estimate'] == 8
    assert result.json()['_revision'] == 3


def test_same_field_conflict_does_not_overwrite_saved_value(client):
    baseline = setup(client)
    alice, bob = deepcopy(baseline), deepcopy(baseline)
    alice['people'][0]['tasks'][0]['status'] = 'Done'
    bob['people'][0]['tasks'][0]['status'] = 'Blocked'
    assert save(client, alice, baseline).status_code == 200
    assert save(client, bob, baseline).status_code == 409
    stored = client.get('/api/resources/scrum').json()
    assert stored['people'][0]['tasks'][0]['status'] == 'Done'
    assert stored['_revision'] == 2


def test_changes_to_different_fields_and_time_entries_merge(client):
    baseline = setup(client)
    alice, bob = deepcopy(baseline), deepcopy(baseline)
    alice['people'][0]['tasks'][0].update(status='Done', entries=[{'id': 'e1', 'note': 'A'}])
    bob['people'][0]['tasks'][0].update(estimate=5, entries=[{'id': 'e2', 'note': 'B'}])
    assert save(client, alice, baseline).status_code == 200
    response = save(client, bob, baseline)
    assert response.status_code == 200, response.text
    task = response.json()['people'][0]['tasks'][0]
    assert task['status'] == 'Done' and task['estimate'] == 5
    assert {entry['id'] for entry in task['entries']} == {'e1', 'e2'}


def test_task_move_merges_with_another_users_edit():
    moved, edited = deepcopy(BOARD), deepcopy(BOARD)
    moved['people'][1]['tasks'].append(moved['people'][0]['tasks'].pop())
    edited['people'][0]['tasks'][0]['estimate'] = 10
    result = merge_board(BOARD, moved, edited)
    assert result['people'][0]['tasks'] == []
    task = next(t for t in result['people'][1]['tasks'] if t['id'] == 'one')
    assert task['estimate'] == 10


def test_delete_vs_edit_conflicts():
    deleted, edited = deepcopy(BOARD), deepcopy(BOARD)
    deleted['people'][0]['tasks'] = []
    edited['people'][0]['tasks'][0]['title'] = 'Changed'
    with pytest.raises(BoardConflict):
        merge_board(BOARD, deleted, edited)


def test_old_clients_cannot_blindly_replace_board(client):
    baseline = setup(client)
    assert client.put('/api/resources/scrum', json=BOARD).status_code == 409
    assert client.get('/api/resources/scrum').json() == baseline


def test_ack_lost_retry_is_idempotent_and_does_not_duplicate_tasks(client):
    baseline = setup(client)
    edit = deepcopy(baseline)
    edit['people'][0]['tasks'].append({'id': 'three', 'title': 'New task'})
    assert save(client, edit, baseline).status_code == 200
    response = save(client, edit, baseline)
    assert response.status_code == 200
    assert len(response.json()['people'][0]['tasks']) == 2


def test_duplicate_task_ids_are_rejected(client):
    baseline = setup(client)
    edit = deepcopy(baseline)
    edit['people'][1]['tasks'].append(deepcopy(edit['people'][0]['tasks'][0]))
    assert save(client, edit, baseline).status_code == 422


def test_tracker_creation_is_idempotent_for_same_board_task(client):
    sprint = client.post('/api/resources/sprints', json={'name': 'Concurrent sprint'}).json()
    url = f"/api/resources/sprints/{sprint['id']}/items"
    body = {'item_id': 'ITEM-01', 'task': 'Shared task'}
    headers = {'X-Board-Task-ID': 'board-task-unique'}
    first = client.post(url, json=body, headers=headers)
    second = client.post(url, json=body, headers=headers)
    assert first.status_code == second.status_code == 200
    assert first.json()['id'] == second.json()['id']
    assert len(client.get(url).json()) == 1


def test_stale_tracker_push_cannot_replace_newer_edit(client):
    sprint = client.post('/api/resources/sprints', json={'name': 'Versioned sprint'}).json()
    url = f"/api/resources/sprints/{sprint['id']}/items"
    body = {'item_id': 'ITEM-01', 'task': 'Original'}
    first = client.post(url, json=body).json()
    item_url = f"/api/resources/items/{first['id']}"
    assert client.put(item_url, json={**body, 'task': 'Newer edit'}).status_code == 200
    stale = client.put(item_url, json=body, headers={'X-Expected-Updated-At': first['updated_at']})
    assert stale.status_code == 409
    assert client.get(item_url).json()['task'] == 'Newer edit'


def test_person_removal_keeps_a_marker_and_preserves_tracker_tasks():
    removed = deepcopy(BOARD)
    removed['people'] = removed['people'][1:]
    result = merge_board(BOARD, removed, BOARD)
    stored = next(person for person in result['people'] if person['id'] == 'a')
    assert stored['deleted'] is True
    assert stored['tasks'] == BOARD['people'][0]['tasks']


def test_old_client_cannot_clear_removal_marker_but_explicit_restore_can():
    removed = deepcopy(BOARD)
    removed['people'][0]['deleted'] = True
    old_client = deepcopy(removed)
    old_client['people'][0].pop('deleted')
    result = merge_board(removed, old_client, removed)
    assert result['people'][0]['deleted'] is True
    restored = deepcopy(result)
    restored['people'][0]['deleted'] = False
    assert merge_board(result, restored, result)['people'][0]['deleted'] is False


def test_removing_person_after_reassigning_tasks_does_not_duplicate_tasks():
    edit = deepcopy(BOARD)
    edit['people'][1]['tasks'].extend(edit['people'][0]['tasks'])
    edit['people'] = edit['people'][1:]
    result = merge_board(BOARD, edit, BOARD)
    assert next(p for p in result['people'] if p['id'] == 'a')['tasks'] == []
    ids = [t['id'] for p in result['people'] for t in p['tasks']]
    assert len(ids) == len(set(ids))
