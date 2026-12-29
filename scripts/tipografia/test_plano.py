import unittest

from plano import acima_da_cabeca, sem_cobrir_o_rosto


class Posicao(unittest.TestCase):
    def test_mantem_quando_nao_cobre(self):
        self.assertEqual(sem_cobrir_o_rosto(1400, 200, (400, 1100), 1920), 1400)

    def test_desce_para_baixo_do_queixo(self):
        self.assertEqual(sem_cobrir_o_rosto(1300, 200, (600, 1400), 1920), 1410)

    def test_sobe_quando_nao_cabe_embaixo(self):
        self.assertEqual(sem_cobrir_o_rosto(1400, 200, (600, 1700), 1920), 180)

    def test_acima_da_cabeca_encolhe_ou_desiste(self):
        self.assertEqual(acima_da_cabeca(600, 200, False, 1920), (355, 1.0))
        topo, escala = acima_da_cabeca(400, 300, False, 1920)
        self.assertLess(escala, 1)
        self.assertAlmostEqual(topo, 1920 * 0.07)
        self.assertIsNone(acima_da_cabeca(200, 300, False, 1920))


if __name__ == "__main__":
    unittest.main()
