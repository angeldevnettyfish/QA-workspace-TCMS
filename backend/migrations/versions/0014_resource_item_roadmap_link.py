"""Link a Resource Management task to a roadmap feature."""
from alembic import op
import sqlalchemy as sa

revision = '0014_resource_item_roadmap_link'
down_revision = '0013_resource_scrum_board'
branch_labels = None
depends_on = None


def upgrade():
    columns = [c['name'] for c in sa.inspect(op.get_bind()).get_columns('resource_items')]
    if 'roadmap_id' not in columns:
        op.add_column('resource_items', sa.Column('roadmap_id', sa.String(length=40), nullable=False, server_default=''))


def downgrade():
    raise RuntimeError('This application migration is intentionally forward-only.')
