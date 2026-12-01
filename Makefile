.PHONY: up test test-quant test-execution test-db

up:
	docker compose up -d

test: test-quant test-execution

test-quant:
	cd services/quant-engine && python3 -m pytest -v

test-execution:
	cd services/execution-engine && npm test

# نیاز به Postgres در حال اجرا (مثلاً docker compose up -d) دارد
test-db:
	cd database && PGPASSWORD=quant_strong_password psql -v ON_ERROR_STOP=1 \
		-h localhost -U quant_user -d quant_saas -f tests/settlement_test.sql
