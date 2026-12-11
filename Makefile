.PHONY: up down destroy status logs

up:
	./scripts/deploy.sh up

down:
	./scripts/deploy.sh down

destroy:
	./scripts/deploy.sh destroy

status:
	./scripts/deploy.sh status

logs:
	./scripts/deploy.sh logs
