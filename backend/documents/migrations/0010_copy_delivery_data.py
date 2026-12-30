from django.db import migrations


def never_emailed(doc) -> bool:
    """True when the row has no email attempt to record.

    Besides rows with no mailbox, this covers in-app documents: 0008 stamped them "sent" to the
    recipient's address at creation time, but no email ever left. A later resend changes those values.
    """
    if not doc.recipient_email:
        return True
    return (
        doc.recipient_id is not None
        and doc.delivery_status == "sent"
        and doc.delivered_at == doc.created_at
        and doc.recipient_email == doc.recipient.email
    )


def copy_to_deliveries(apps, schema_editor):
    alias = schema_editor.connection.alias
    Document = apps.get_model("documents", "Document")
    Delivery = apps.get_model("documents", "Delivery")
    for doc in Document.objects.using(alias).select_related("recipient").iterator():
        if never_emailed(doc):
            continue
        sent = doc.delivery_status == "sent"
        Delivery.objects.using(alias).create(
            document_id=doc.pk,
            triggered_by_id=doc.sender_id,
            # The From address of old emails was not recorded.
            from_address="",
            to_address=doc.recipient_email,
            status=doc.delivery_status,
            error=doc.delivery_error,
            # Only successful sends have their own time; otherwise the document date is the best known.
            created_at=(sent and doc.delivered_at) or doc.created_at,
            delivered_at=doc.delivered_at if sent else None,
        )


def copy_back(apps, schema_editor):
    """Restore the columns from the latest attempt. Older attempts are dropped with the table."""
    alias = schema_editor.connection.alias
    Document = apps.get_model("documents", "Document")
    Delivery = apps.get_model("documents", "Delivery")
    for row in Delivery.objects.using(alias).order_by("created_at").iterator():
        Document.objects.using(alias).filter(pk=row.document_id).update(
            recipient_email=row.to_address,
            delivery_status=row.status,
            delivery_error=row.error,
            delivered_at=row.delivered_at,
        )


class Migration(migrations.Migration):
    # Separate from the schema steps so PostgreSQL never mixes row updates and DDL in one transaction.
    dependencies = [("documents", "0009_delivery")]

    operations = [migrations.RunPython(copy_to_deliveries, copy_back)]
