"""E-posta gönderimi. SMTP bilgileri yalnızca .env dosyasından okunur."""
import logging
import smtplib
import ssl
from email.message import EmailMessage
from html import escape

from app.core.config import settings

logger = logging.getLogger('uvicorn.error')


def is_configured() -> bool:
    return bool(settings.smtp_host and (settings.smtp_from or settings.smtp_user))


def send_code(to: str, name: str, subject: str, intro: str, code: str, minutes: int) -> bool:
    message = EmailMessage()
    message['Subject'] = subject
    message['From'] = f'PatiDestek <{settings.smtp_from or settings.smtp_user}>'
    message['To'] = to
    footer = f'Kod {minutes} dakika geçerlidir. Bu isteği sen yapmadıysan e-postayı yok sayabilirsin. Kodu kimseyle paylaşma.'
    message.set_content(f'Merhaba {name},\n\n{intro}\n\n{code}\n\n{footer}\n\nPatiDestek')
    message.add_alternative(f'''<div style="background:#13221A;padding:32px 16px;font-family:Arial,sans-serif">
<div style="max-width:440px;margin:auto;background:#1B2C23;border-radius:16px;padding:28px;color:#F1F3F4">
<div style="font-size:20px;font-weight:bold;color:#DCC794">PatiDestek</div>
<p style="line-height:1.6">Merhaba {escape(name)},<br>{escape(intro)}</p>
<div style="font-size:34px;font-weight:bold;letter-spacing:10px;text-align:center;background:#13221A;border-radius:12px;padding:18px 8px;color:#DCC794">{code}</div>
<p style="font-size:13px;line-height:1.6;color:#BAC5BE">{footer}</p></div></div>''', subtype='html')
    try:
        context = ssl.create_default_context()
        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=15, context=context)
        else:
            server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15)
        with server:
            if settings.smtp_port != 465:
                server.starttls(context=context)
            if settings.smtp_user:
                server.login(settings.smtp_user, settings.smtp_password or '')
            server.send_message(message)
        return True
    except (smtplib.SMTPException, OSError) as exc:
        logger.error('E-posta gönderilemedi: %s', type(exc).__name__)
        return False
