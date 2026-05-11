using Microsoft.Win32;
using System.Collections.ObjectModel;
using System.ComponentModel;
using System.IO;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;

namespace TaxManager
{
    public partial class MainWindow : Window, INotifyPropertyChanged
    {
        private TaxItem selectedTax;
        private Brush? nameBackground;
        private Brush? baseAmountBackground;
        private Brush? taxRateBackground;

        public event PropertyChangedEventHandler? PropertyChanged;

        public MainWindow()
        {
            InitializeComponent();
            TaxItems = [];
            selectedTax = new TaxItem();
            nameBackground = Brushes.White;
            baseAmountBackground = Brushes.White;
            taxRateBackground = Brushes.White;
            DataContext = this;

            LoadData("../../../adatok.txt");
        }

        public ObservableCollection<TaxItem> TaxItems { get; set; }

        public TaxItem SelectedTax
        {
            get => selectedTax;
            set
            {
                selectedTax = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(SelectedTax)));
                NameBackground = Brushes.White;
                BaseAmountBackground = Brushes.White;
                TaxRateBackground = Brushes.White;
            }
        }

        public Brush? NameBackground
        {
            get => nameBackground;
            set
            {
                nameBackground = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(NameBackground)));
            }
        }

        public Brush? BaseAmountBackground
        {
            get => baseAmountBackground;
            set
            {
                baseAmountBackground = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(BaseAmountBackground)));
            }
        }

        public Brush? TaxRateBackground
        {
            get => taxRateBackground;
            set
            {
                taxRateBackground = value;
                PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(nameof(TaxRateBackground)));
            }
        }

        private void ListBox_MouseDown(object sender, MouseButtonEventArgs e)
        {
            ListBox.SelectedItem = null;
            SelectedTax = new TaxItem();
        }

        private void btnAdd_Click(object sender, RoutedEventArgs e)
        {
            Brush g = Brushes.LightGreen;
            Brush r = Brushes.LightCoral;

            NameBackground = SelectedTax.Name == "" ? r : g;
            BaseAmountBackground = SelectedTax.BaseAmount <= 0 ? r : g;
            TaxRateBackground = SelectedTax.TaxRate < 0 || SelectedTax.TaxRate >= 100 ? r : g;

            if (NameBackground == r || BaseAmountBackground == r || TaxRateBackground == r) return;

            TaxItems.Add(SelectedTax.Clone());
            SelectedTax = new TaxItem();
        }

        private void btnNew_Click(object sender, RoutedEventArgs e)
        {
            ListBox.SelectedItem = null;
            SelectedTax = new TaxItem();
        }

        private void btnDelete_Click(object sender, RoutedEventArgs e)
        {
            if (SelectedTax == null || !TaxItems.Contains(SelectedTax)) return;
            TaxItems.Remove(SelectedTax);
            SelectedTax = new TaxItem();
        }

        private void btnSave_Click(object sender, RoutedEventArgs e)
        {
            SaveFileDialog dialog = new SaveFileDialog();
            dialog.Filter = "Szöveges fájl (*.txt)|*.txt";
            dialog.FileName = "adatok.txt";
            bool? result = dialog.ShowDialog();
            if (result != true) return;

            using (StreamWriter sw = new StreamWriter(dialog.FileName))
            {
                foreach (TaxItem item in TaxItems)
                {
                    sw.WriteLine($"{item.Name}|{item.BaseAmount}|{item.TaxRate}|{item.DueDate:yyyy-MM-dd}|{item.IsPaid}");
                }
            }
        }

        private void LoadData(string filePath)
        {
            if (!File.Exists(filePath)) return;

            try
            {
                TaxItems.Clear();
                using (StreamReader sr = new StreamReader(filePath))
                {
                    while (!sr.EndOfStream)
                    {
                        string[] temp = sr.ReadLine()!.Split('|');
                        string name = temp[0];
                        double baseAmount = double.Parse(temp[1]);
                        int taxRate = int.Parse(temp[2]);
                        DateTime dueDate = DateTime.Parse(temp[3]);
                        bool isPaid = bool.Parse(temp[4]);
                        TaxItems.Add(new TaxItem(name, baseAmount, taxRate, dueDate, isPaid));
                    }
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "Error", MessageBoxButton.OK, MessageBoxImage.Error);
            }
        }

        private void btnLoad_Click(object sender, RoutedEventArgs e)
        {
            OpenFileDialog dialog = new OpenFileDialog();
            dialog.Filter = "Szöveges fájl (*.txt)|*.txt";
            if (dialog.ShowDialog() == true)
            {
                LoadData(dialog.FileName);
            }
        }
    }
}