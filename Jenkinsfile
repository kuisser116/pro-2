pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '15'))
    }

    environment {
        COMPOSE_PROJECT_TEST = 'pro2-test'
        COMPOSE_PROJECT_PROD = 'pro2-prod'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                sh 'git rev-parse --short HEAD'
            }
        }

        stage('Backend: dependencias y pruebas') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                    sh 'npm test'
                }
            }
        }

        stage('Frontend: dependencias y build') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm run build'
                }
            }
        }

        stage('Deploy TEST') {
            when { branch 'test' }
            steps {
                withCredentials([file(credentialsId: 'pro-2-env-test', variable: 'ENV_FILE')]) {
                    sh '''
                        set -e
                        docker compose -p ${COMPOSE_PROJECT_TEST} -f docker-compose.test.yml --env-file "$ENV_FILE" build --no-cache
                        docker compose -p ${COMPOSE_PROJECT_TEST} -f docker-compose.test.yml --env-file "$ENV_FILE" up -d --force-recreate
                        docker image prune -f
                    '''
                }
            }
        }

        stage('Deploy PROD') {
            when { branch 'prod' }
            steps {
                withCredentials([file(credentialsId: 'pro-2-env-prod', variable: 'ENV_FILE')]) {
                    sh '''
                        set -e
                        docker compose -p ${COMPOSE_PROJECT_PROD} -f docker-compose.prod.yml --env-file "$ENV_FILE" build --no-cache
                        docker compose -p ${COMPOSE_PROJECT_PROD} -f docker-compose.prod.yml --env-file "$ENV_FILE" up -d --force-recreate
                        docker image prune -f
                    '''
                }
            }
        }

        stage('Verificación') {
            when { anyOf { branch 'test'; branch 'prod' } }
            steps {
                sh '''
                    set -e
                    if [ "$BRANCH_NAME" = "prod" ]; then
                        contenedor=pro2-prod-backend
                    else
                        contenedor=pro2-test-backend
                    fi

                    if ! docker inspect "$contenedor" >/dev/null 2>&1; then
                        echo "No existe el contenedor $contenedor" >&2
                        docker ps -a
                        exit 1
                    fi

                    # El contenedor tarda en levantar la API: reintentar hasta 60s
                    intento=1
                    until docker exec "$contenedor" wget -qO- http://127.0.0.1:4002/api/health; do
                        if [ "$intento" -ge 30 ]; then
                            echo "El backend no respondió en 60s" >&2
                            docker logs --tail 50 "$contenedor" || true
                            exit 1
                        fi
                        echo "Backend aún no listo (intento $intento), reintentando en 2s..."
                        sleep 2
                        intento=$((intento + 1))
                    done
                    echo "Backend OK tras $intento intento(s)"
                '''
            }
        }
    }

    post {
        success {
            echo "Pipeline de pro-2 finalizado correctamente en la rama ${env.BRANCH_NAME}"
        }
        failure {
            echo "Pipeline de pro-2 falló en la rama ${env.BRANCH_NAME}"
        }
    }
}
