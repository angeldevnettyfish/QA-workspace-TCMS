"""Parent / child relationship between Resource Management tasks."""
from alembic import op
import sqlalchemy as sa

revision = '0017_resource_item_parent'
down_revision = '0016_scrum_board_revision'
branch_labels = None
depends_on = None


def upgrade():
    columns = [c['name'] for c in sa.inspect(op.get_bind()).get_columns('resource_items')]
    if 'parent_id' not in columns:
        with op.batch_alter_table('resource_items') as batch:
            batch.add_column(sa.Column('parent_id', sa.Integer(), nullable=True))
            batch.create_foreign_key('fk_resource_items_parent', 'resource_items', ['parent_id'], ['id'], ondelete='SET NULL')
            batch.create_index('ix_resource_items_parent_id', ['parent_id'])


def downgrade():
    raise RuntimeError('This application migration is intentionally forward-only.')
