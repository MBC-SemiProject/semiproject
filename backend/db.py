
from datetime import datetime

from sqlalchemy import String, Text, DateTime, create_engine, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session
import os

DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "1234")
DB_HOST = os.getenv("DB_HOST", "mysql")
DB_PORT = os.getenv("DB_PORT", "3306")
DB_NAME = os.getenv("DB_NAME", "sample_db")

DATABASE_URL = f"mysql+pymysql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}"

engine = create_engine(DATABASE_URL)

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = "users"

    user_id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    employee_number: Mapped[str] = mapped_column(String(50), nullable=False)
    email: Mapped[str] = mapped_column(String(100), nullable=False)
    password: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(50), nullable=False)
    department: Mapped[str] = mapped_column(String(50), nullable=False)
    role: Mapped[str | None] = mapped_column(String(20), nullable=True)
    phone: Mapped[str] = mapped_column(String(20), nullable=False)
    address: Mapped[str | None] = mapped_column(String(255), nullable=True)
    birth_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True) 
    gender: Mapped[str] = mapped_column(String(1), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        server_default=func.now()
    )

def get_db():
    with Session(engine) as session:
        yield session

def get_employee_number(session: Session, employee_number: str):
    stmt = select(User).where(User.employee_number == employee_number)
    return session.scalar(stmt)

def create_user(
    session: Session,
    employee_number: str,
    email: str,
    password: str,
    name: str,
    department: str,
    phone: str,
    gender: str,
    role: str | None = "user",
    address: str | None = None,
    birth_date = None
):
    user = User(
        employee_number=employee_number,
        email=email,
        password=password,
        name=name,
        department=department,
        phone=phone,
        gender=gender,
        role=role,
        address=address,
        birth_date=birth_date
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    return user
