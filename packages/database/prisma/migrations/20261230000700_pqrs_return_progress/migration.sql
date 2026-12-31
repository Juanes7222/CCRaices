BEGIN;

CREATE TYPE public.pqrs_return_step AS ENUM ('received', 'refunded');

CREATE TABLE public.pqrs_return_progress (
    case_id UUID NOT NULL REFERENCES public.pqrs_cases(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    step public.pqrs_return_step NOT NULL,
    request_id UUID NOT NULL,
    actor_id UUID NOT NULL REFERENCES public.pqrs_staff(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    receipt_name VARCHAR(120),
    receipt_byte_size INTEGER,
    receipt_content BYTEA,
    PRIMARY KEY (case_id, step),
    UNIQUE (case_id, request_id),
    CONSTRAINT pqrs_return_progress_receipt_check CHECK (
        (step = 'received' AND receipt_name IS NULL AND receipt_byte_size IS NULL AND receipt_content IS NULL)
        OR (step = 'refunded' AND receipt_name IS NOT NULL AND char_length(btrim(receipt_name)) > 0
            AND receipt_byte_size IS NOT NULL AND receipt_byte_size BETWEEN 1 AND 2097152
            AND receipt_content IS NOT NULL AND octet_length(receipt_content) = receipt_byte_size)
    )
);

COMMIT;
