.PHONY: up down destroy restart rollback backup status logs

up:
	./scripts/deploy.sh up

down:
	./scripts/deploy.sh down

destroy:
	./scripts/deploy.sh destroy

restart:
	./scripts/deploy.sh restart

rollback:
	./scripts/deploy.sh rollback

backup:
	./scripts/deploy.sh backup

status:
	./scripts/deploy.sh status

logs:
	./scripts/deploy.sh logs
