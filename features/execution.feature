# language: pt
Funcionalidade: Fila de execução (participante do Saga)
  Como orquestrador (OS Service)
  Quero enfileirar, executar e (se preciso) falhar a produção de uma OS
  Para que a saga avance no caminho feliz ou dispare compensação na falha

  Contexto:
    Dado um Execution Service com barramento em memória

  Cenário: Caminho feliz — start -> started -> completed
    Quando chega o comando "execution.start.requested" para a OS "so-100"
    Então o job "so-100" fica no estado "Queued"
    E o evento "execution.started" é publicado para a OS "so-100"
    Quando a execução da OS "so-100" avança
    Então o job "so-100" fica no estado "InProgress"
    Quando a execução da OS "so-100" avança
    Então o job "so-100" fica no estado "Completed"
    E o evento "execution.completed" é publicado para a OS "so-100"

  Cenário: Falha — fail publica execution.failed (dispara compensação)
    Quando chega o comando "execution.start.requested" para a OS "so-200"
    E a execução da OS "so-200" falha com motivo "peça em falta"
    Então o job "so-200" fica no estado "Failed"
    E o evento "execution.failed" é publicado para a OS "so-200" com motivo "peça em falta"

  Cenário: Compensação — cancel marca o job Cancelled de forma idempotente
    Quando chega o comando "execution.start.requested" para a OS "so-300"
    E chega o comando "execution.cancel.requested" para a OS "so-300"
    Então o job "so-300" fica no estado "Cancelled"
    Quando chega o comando "execution.cancel.requested" para a OS "so-300"
    Então o job "so-300" fica no estado "Cancelled"
