// Testes automatizados com o @dorivaldongoma/automation-engine (gerado pelo automation-init).
// Pull requests (multibranch, CHANGE_ID): análise de impacto e suite @ci. Agendado ou manual: todos os
// projectos, publicação no AIO (com AIO_TESTS_AUTH_TOKEN) e aviso no Teams (com TEAMS_WEBHOOK_URL).
// Agente com Node 24 e bash. Credenciais (Secret text): automation-engine-token (read:packages do GitHub
// Packages); opcionais, aio-tests-auth-token e teams-webhook-url. Sem plugins além dos do Pipeline.
// As entradas correm uma de cada vez: partilham o workspace e a pasta reports/.

def entries = []

pipeline {
  agent any

  triggers {
    cron('H 4 * * *')
  }

  environment {
    AUTOMATION_ENGINE_TOKEN = credentials('automation-engine-token')
    AUTOMATION_ENV_PORTAL_URL = 'https://demo.playwright.dev/todomvc'
    AUTOMATION_ENV_LOJA_URL = 'https://practicesoftwaretesting.com'
    AUTOMATION_ENV_LOJA_API_HOST = 'https://api.practicesoftwaretesting.com'
    AUTOMATION_ENV_LOJA_CUSTOMER_USER = 'customer2@practicesoftwaretesting.com'
    AUTOMATION_ENV_LOJA_CUSTOMER_PASSWORD = 'welcome01'
    AUTOMATION_ENV_LOJA_ADMIN_USER = 'admin@practicesoftwaretesting.com'
    AUTOMATION_ENV_LOJA_ADMIN_PASSWORD = 'welcome01'
    AUTOMATION_ENV_SWAGLABS_URL = 'https://www.saucedemo.com'
    AUTOMATION_ENV_SWAGLABS_STANDARD_USER = 'standard_user'
    AUTOMATION_ENV_SWAGLABS_STANDARD_PASSWORD = 'secret_sauce'
    AUTOMATION_ENV_SWAGLABS_LOCKED_OUT_USER = 'locked_out_user'
    AUTOMATION_ENV_SWAGLABS_LOCKED_OUT_PASSWORD = 'secret_sauce'
    AUTOMATION_ENV_CATALOGO_API_HOST = 'https://api.practicesoftwaretesting.com'
    AUTOMATION_ENV_HRM_URL = 'https://opensource-demo.orangehrmlive.com'
    AUTOMATION_ENV_HRM_API_HOST = 'https://opensource-demo.orangehrmlive.com/web/index.php/api/v2/'
    AUTOMATION_ENV_HRM_ADMIN_USER = 'Admin'
    AUTOMATION_ENV_HRM_ADMIN_PASSWORD = 'admin123'
  }

  stages {
    stage('Dependências') {
      steps {
        script {
          // O Jenkins não expõe a causa da execução às variáveis: o motor lê-a de AUTOMATION_CI_EVENT.
          def timer = currentBuild.getBuildCauses('hudson.triggers.TimerTrigger$TimerTriggerCause')
          env.AUTOMATION_CI_EVENT = timer ? 'schedule' : (env.CHANGE_ID ? 'pull_request' : 'manual')
        }
        // O workspace do Jenkins fica de uma execução para a outra: os relatórios antigos entravam na publicação.
        sh 'rm -rf ci-reports ci-reports-html reports teams-summary.md teams-payload.json nightly-summary.json'
        sh 'npm ci --no-audit --no-fund && npx playwright install chromium'
      }
    }

    stage('Matrizes') {
      steps {
        script {
          if (env.CHANGE_ID) {
            sh '''
              git fetch --no-tags origin "+refs/heads/${CHANGE_TARGET}:refs/remotes/origin/${CHANGE_TARGET}"
              AUTOMATION_CI_OUTPUTS=impact.env npx automation-impact-analysis
              npx automation-ci matrices --mode pr --runner optional --kinds web,api --exclude-environments PRD --impact-file impact.env --format jenkins
            '''
          } else {
            sh 'npx automation-ci matrices --mode nightly --runner optional --kinds web,api --format jenkins'
          }
          entries = readFile('automation-matrix.tsv').readLines().findAll { it.trim() }.collect { line ->
            def parts = line.split('\t', 2)
            [name: parts[0], entry: parts[1]]
          }
          echo "Entradas: ${entries.size()}"
        }
      }
    }

    stage('Testes') {
      steps {
        script {
          for (item in entries) {
            def current = item
            stage(current.name) {
              withEnv(["AUTOMATION_ENTRY=${current.entry}"]) {
                catchError(buildResult: 'FAILURE', stageResult: 'FAILURE') {
                  sh 'npx automation-ci env && npx automation-ci run'
                }
              }
            }
          }
        }
      }
    }

    stage('Publicação') {
      when {
        expression { !env.CHANGE_ID && entries.size() > 0 }
      }
      steps {
        script {
          // Só as credenciais que existem: sem elas, o automation-ci publish ignora o AIO ou o Teams.
          def bindings = []
          [['aio-tests-auth-token', 'AIO_TESTS_AUTH_TOKEN'], ['teams-webhook-url', 'TEAMS_WEBHOOK_URL']].each { pair ->
            try {
              withCredentials([string(credentialsId: pair[0], variable: pair[1])]) {}
              bindings << string(credentialsId: pair[0], variable: pair[1])
            } catch (ignored) {
              echo "Sem a credencial ${pair[0]}."
            }
          }
          withCredentials(bindings) {
            sh 'npx automation-ci publish'
          }
        }
      }
    }
  }

  post {
    always {
      archiveArtifacts artifacts: 'ci-reports/**, ci-reports-html/**, teams-summary.md', allowEmptyArchive: true
    }
  }
}
