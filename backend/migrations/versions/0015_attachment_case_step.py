"""Attachments can belong to a test case, and to one step of it."""
from alembic import op
import sqlalchemy as sa

revision = '0015_attachment_case_step'
down_revision = '0014_resource_item_roadmap_link'
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    if 'attachments' not in inspector.get_table_names():
        return
    columns = [c['name'] for c in inspector.get_columns('attachments')]
    if 'case_id' not in columns:
        op.add_column('attachments', sa.Column('case_id', sa.Integer(), nullable=True))
    if 'step_id' not in columns:
        op.add_column('attachments', sa.Column('step_id', sa.String(length=40), nullable=True))


def downgrade():
    raise RuntimeError('This application migration is intentionally forward-only.')
