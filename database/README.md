# database/

Local development uses SQLite: `database/startup_code.db` (git-ignored, created automatically).
Production uses PostgreSQL via `DATABASE_URL`.

Schema is managed by Alembic (migrations live in `backend/alembic/versions/`):

    cd backend
    alembic upgrade head        # create / update tables
    alembic downgrade base      # tear everything down
    alembic revision --autogenerate -m "describe change"   # after editing app/models.py

Tables: users, categories, books, orders, payments, purchases, download_logs, contact_messages.
Money is stored as integer paise (INR x 100). `payments.razorpay_payment_id` and
`purchases(user_id, book_id)` are UNIQUE, which is what makes payment handling duplicate-proof.
