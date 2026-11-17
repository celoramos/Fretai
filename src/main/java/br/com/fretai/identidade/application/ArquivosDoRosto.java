package br.com.fretai.identidade.application;

import br.com.fretai.arquivo.domain.ArmazenamentoArquivos;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Apaga selfies do armazenamento só depois do commit: se a transação desfizer a decisão, o arquivo ainda está lá
 * para o admin olhar. Falha ao apagar vira log, não erro para quem decidiu.
 */
@Component
class ArquivosDoRosto {

    private static final Logger log = LoggerFactory.getLogger(ArquivosDoRosto.class);

    private final ArmazenamentoArquivos armazenamento;

    ArquivosDoRosto(ArmazenamentoArquivos armazenamento) {
        this.armazenamento = armazenamento;
    }

    void apagarDepoisDoCommit(List<String> chaves) {
        if (chaves.isEmpty()) {
            return;
        }
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            apagar(chaves);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                apagar(chaves);
            }
        });
    }

    private void apagar(List<String> chaves) {
        for (String chave : chaves) {
            try {
                armazenamento.apagar(chave);
            } catch (RuntimeException e) {
                log.error("Não deu para apagar {} do armazenamento; apague à mão.", chave, e);
            }
        }
    }
}
