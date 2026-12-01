.PHONY: up test test-quant test-execution

up:
	docker compose up -d

test: test-quant test-execution

test-quant:
	cd services/quant-engine && python3 -m pytest -v

test-execution:
	cd services/execution-engine && npm test
