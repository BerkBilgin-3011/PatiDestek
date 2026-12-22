"""Mevcut veritabanına eksik sütunları ekler. Kayıtları silmez veya değiştirmez."""
import logging

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

NEW_COLUMNS = {
    'users': {
        'avatar': 'VARCHAR(30)',
        'session_version': 'INTEGER NOT NULL DEFAULT 0',
        'deleted_at': 'TIMESTAMP',
    },
    'assigned_tasks': {
        'task_type': "VARCHAR(30) NOT NULL DEFAULT 'other'",
        'location_name': 'VARCHAR(200)',
        'latitude': 'FLOAT',
        'longitude': 'FLOAT',
        'review_note': 'VARCHAR(1000)',
        'campaign_id': 'INTEGER',
    },
    'notifications': {
        'link_type': 'VARCHAR(20)',
        'link_id': 'INTEGER',
    },
    'emergency_reports': {
        'incident_type': "VARCHAR(30) NOT NULL DEFAULT 'other'",
        'location_name': 'VARCHAR(200)',
    },
}


def add_missing_columns(engine: Engine) -> list[str]:
    if engine.dialect.name == 'postgresql':
        with engine.connect().execution_options(isolation_level='AUTOCOMMIT') as connection:
            connection.execute(text("ALTER TYPE needtype ADD VALUE IF NOT EXISTS 'nest'"))
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    added = []
    for table, columns in NEW_COLUMNS.items():
        if table not in tables:
            continue
        existing = {column['name'] for column in inspector.get_columns(table)}
        for name, definition in columns.items():
            if name in existing:
                continue
            with engine.begin() as connection:
                connection.execute(text(f'ALTER TABLE {table} ADD COLUMN {name} {definition}'))
            added.append(f'{table}.{name}')
    if added:
        logger.info('Veritabanına eklenen sütunlar: %s', ', '.join(added))
    return added
