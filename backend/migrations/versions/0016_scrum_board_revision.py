"""Protect shared board updates with optimistic concurrency."""
from alembic import op
import sqlalchemy as sa

revision = '0016_scrum_board_revision'
down_revision = '0015_attachment_case_step'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'resource_scrum_board' in inspector.get_table_names() and 'revision' not in {
        col['name'] for col in inspector.get_columns('resource_scrum_board')
    }:
        op.add_column('resource_scrum_board', sa.Column('revision', sa.Integer(), nullable=False, server_default='0'))

    if 'resource_items' in inspector.get_table_names() and 'board_task_id' not in {
        col['name'] for col in inspector.get_columns('resource_items')
    }:
        op.add_column('resource_items', sa.Column('board_task_id', sa.String(200), nullable=True))
        op.create_index('uq_resource_items_board_task_id', 'resource_items', ['board_task_id'], unique=True)


def downgrade():
    raise RuntimeError('This migration is intentionally forward-only.')
