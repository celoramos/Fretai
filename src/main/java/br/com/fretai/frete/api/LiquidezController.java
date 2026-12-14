package br.com.fretai.frete.api;

import br.com.fretai.frete.application.LiquidezService;
import br.com.fretai.frete.application.dto.LiquidezResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/liquidez")
public class LiquidezController {

    private final LiquidezService liquidezService;

    public LiquidezController(LiquidezService liquidezService) {
        this.liquidezService = liquidezService;
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public LiquidezResponse medir(@RequestParam(defaultValue = "30") int dias) {
        return liquidezService.medir(dias);
    }
}
