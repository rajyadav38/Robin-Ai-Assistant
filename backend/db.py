import mysql.connector
import os
import certifi
from dotenv import load_dotenv

load_dotenv()


def get_db():
    conn = mysql.connector.connect(
        host=os.environ["DB_HOST"],
        user=os.environ["DB_USER"],
        password=os.environ["DB_PASSWORD"],
        database=os.environ["DB_NAME"],
        port=int(os.getenv("DB_PORT", "3306")),

        connection_timeout=30,

        use_pure=(os.name == "nt"),

        ssl_ca=certifi.where(),
        ssl_verify_cert=True,
        ssl_verify_identity=True
    )

    cursor = conn.cursor(dictionary=True)

    return conn, cursor