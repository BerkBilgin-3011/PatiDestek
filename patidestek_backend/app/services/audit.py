import json
from sqlalchemy.orm import Session
from app.models.entities import AuditLog

def audit(db: Session, actor_id, action, target_type, target_id, metadata=None):
    db.add(AuditLog(actor_id=actor_id, action=action, target_type=target_type, target_id=str(target_id), metadata_json=json.dumps(metadata or {}, ensure_ascii=False)))
