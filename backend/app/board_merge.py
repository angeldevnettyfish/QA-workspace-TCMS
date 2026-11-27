"""Three-way board merge: stale browsers cannot silently replace other edits."""
from copy import deepcopy

MISSING = object()


class BoardConflict(ValueError):
    pass


def merge_value(base, local, remote, path='board'):
    if local == base:
        return remote
    if remote == base or local == remote:
        return local
    if base is MISSING and isinstance(local, dict) and isinstance(remote, dict):
        base = {}
    if all(isinstance(value, dict) for value in (base, local, remote)):
        result = {}
        for key in dict.fromkeys([*remote, *local, *base]):
            value = merge_value(base.get(key, MISSING), local.get(key, MISSING), remote.get(key, MISSING), f'{path}.{key}')
            if value is not MISSING:
                result[key] = value
        return result
    if all(isinstance(value, list) for value in (base, local, remote)):
        if all(isinstance(item, dict) and item.get('id') for value in (base, local, remote) for item in value):
            maps = [{item['id']: item for item in value} for value in (base, local, remote)]
            if any(len(mapping) != len(value) for mapping, value in zip(maps, (base, local, remote))):
                raise BoardConflict(f'{path}: duplicate IDs')
            merged = merge_value(*maps, path)
            return list(merged.values())
    # Metadata is derived, rather than an independently editable field.
    if path.endswith('.updatedAt') and isinstance(local, str) and isinstance(remote, str):
        return max(local, remote)
    raise BoardConflict(path)


def flatten(board):
    people, tasks, sprints = {}, {}, {}
    for person in board.get('people', []):
        pid = person.get('id')
        if not pid or pid in people:
            raise ValueError('People require unique IDs')
        people[pid] = {key: value for key, value in person.items() if key != 'tasks'}
        for task in person.get('tasks', []):
            tid = task.get('id')
            if not tid or tid in tasks:
                raise ValueError('Tasks require unique IDs across the board')
            tasks[tid] = {**task, '_owner': pid}
    for sprint in board.get('sprints', []):
        sid = sprint.get('id')
        if not sid or sid in sprints:
            raise ValueError('Sprints require unique IDs')
        sprints[sid] = sprint
    return {'people': people, 'tasks': tasks, 'sprints': sprints}


def merge_board(base, local, remote):
    # Older clients omit the removal flag. They must not resurrect a removed card.
    local = deepcopy(local)
    removed_ids = {person['id'] for person in remote.get('people', []) if person.get('deleted')}
    for person in local.get('people', []):
        if person.get('id') in removed_ids and 'deleted' not in person:
            person['deleted'] = True
    merged = deepcopy(merge_value(flatten(base), flatten(local), flatten(remote)))
    people = {pid: {**person, 'tasks': []} for pid, person in merged['people'].items()}
    for task in merged['tasks'].values():
        owner = task.pop('_owner')
        if owner not in people:
            raise BoardConflict('Task owner was removed by another user')
        people[owner]['tasks'].append(task)
    # Preserve a removal marker for old clients that still delete the whole record.
    # The marker prevents tracker sync from recreating the same person on refresh.
    for person in remote.get('people', []):
        if person['id'] not in people:
            kept_tasks = [deepcopy(task) for task in person.get('tasks', []) if task['id'] not in merged['tasks']]
            people[person['id']] = {**deepcopy(person), 'deleted': True, 'tasks': kept_tasks}
    # Display/filter preferences belong to each browser, not the shared board.
    return {**remote, 'people': list(people.values()), 'sprints': list(merged['sprints'].values())}
